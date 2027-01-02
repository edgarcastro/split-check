# functions/main.py
import base64
import os

import openai
from firebase_admin import initialize_app
from firebase_functions import https_fn, logger, options

from receipt import (
    REQUEST_TIMEOUT_SECONDS,
    UnreadableReceiptError,
    extract_receipt,
)

initialize_app()

# Check if running in emulator
IS_EMULATOR = os.environ.get("FUNCTIONS_EMULATOR") == "true"


# Kill switch: while False, analyze_receipt rejects every request before reaching
# OpenAI. Keep it in sync with RECEIPT_OCR_ENABLED in src/constants/index.ts.
RECEIPT_OCR_ENABLED = True


# Error codes that frontend can interpret
class OCRErrorCode:
    BAD_DOCUMENT = "BAD_DOCUMENT"
    UNSUPPORTED_FORMAT = "UNSUPPORTED_FORMAT"
    DOCUMENT_TOO_LARGE = "DOCUMENT_TOO_LARGE"
    SERVICE_BUSY = "SERVICE_BUSY"
    RATE_LIMITED = "RATE_LIMITED"
    SERVICE_ERROR = "SERVICE_ERROR"
    INTERNAL_ERROR = "INTERNAL_ERROR"


SUPPORTED_MIME_TYPES = ("image/jpeg", "image/png")

MAX_FILE_SIZE = 2 * 1024 * 1024  # 2 MB; the frontend shrinks photos below this


def ocr_error(
    code: https_fn.FunctionsErrorCode,
    error_code: str,
    message: str,
    retryable: bool = False,
) -> https_fn.HttpsError:
    """Build an error the frontend can translate and, if retryable, offer to retry."""
    return https_fn.HttpsError(
        code=code,
        message=message,
        details={"errorCode": error_code, "retryable": retryable},
    )


def decode_image(file_data: object, content_type: object) -> bytes:
    """Validate the request payload and return the image bytes."""
    invalid = https_fn.FunctionsErrorCode.INVALID_ARGUMENT

    if content_type not in SUPPORTED_MIME_TYPES:
        raise ocr_error(
            invalid, OCRErrorCode.UNSUPPORTED_FORMAT, "Unsupported file type"
        )

    try:
        image = base64.b64decode(file_data, validate=True)
    except (ValueError, TypeError):
        # binascii.Error subclasses ValueError; TypeError covers non-string payloads
        raise ocr_error(
            invalid, OCRErrorCode.BAD_DOCUMENT, "Invalid base64 file data"
        ) from None

    if not image:
        raise ocr_error(invalid, OCRErrorCode.BAD_DOCUMENT, "File is empty")
    if len(image) > MAX_FILE_SIZE:
        raise ocr_error(invalid, OCRErrorCode.DOCUMENT_TOO_LARGE, "File too large")

    return image


def map_openai_error(error: openai.OpenAIError) -> https_fn.HttpsError:
    """Translate an OpenAI error without exposing its message to the client."""
    unavailable = https_fn.FunctionsErrorCode.UNAVAILABLE

    # insufficient_quota is also a 429, but retrying cannot fix it
    if getattr(error, "code", None) == "insufficient_quota":
        return ocr_error(
            unavailable, OCRErrorCode.SERVICE_ERROR, "Receipt service unavailable"
        )
    if isinstance(error, openai.RateLimitError):
        return ocr_error(
            unavailable, OCRErrorCode.RATE_LIMITED, "Too many requests", retryable=True
        )
    # APITimeoutError is a subclass of APIConnectionError
    if isinstance(error, (openai.APIConnectionError, openai.InternalServerError)):
        return ocr_error(
            unavailable,
            OCRErrorCode.SERVICE_BUSY,
            "Receipt service busy",
            retryable=True,
        )
    if isinstance(error, openai.BadRequestError) and "image" in (error.code or ""):
        return ocr_error(
            https_fn.FunctionsErrorCode.INVALID_ARGUMENT,
            OCRErrorCode.BAD_DOCUMENT,
            "The image could not be read",
        )
    return ocr_error(
        https_fn.FunctionsErrorCode.INTERNAL,
        OCRErrorCode.INTERNAL_ERROR,
        "Internal server error",
    )


@https_fn.on_call(
    secrets=["OPENAI_API_KEY"],
    enforce_app_check=not IS_EMULATOR,
    # Worst case is three model calls of REQUEST_TIMEOUT_SECONDS each
    timeout_sec=120,
    memory=options.MemoryOption.MB_512,
    # Bounds how many scans can run at once, and so how fast a burst can spend
    max_instances=3,
    concurrency=10,
)
def analyze_receipt(req: https_fn.CallableRequest) -> dict:
    """
    Read a receipt image with an OpenAI vision model.

    Expects callable request with data containing:
    - fileData: base64-encoded image file (JPEG or PNG)
    - contentType: MIME type of the file

    Returns dict with:
    - items: list of {name, price, quantity}, where price is per unit
    - summary: {subtotal, tax, tip, total, service_charge, reconciled}
    """
    if not RECEIPT_OCR_ENABLED:
        raise ocr_error(
            https_fn.FunctionsErrorCode.UNAVAILABLE,
            OCRErrorCode.SERVICE_ERROR,
            "Receipt scanning is temporarily disabled",
        )

    data = req.data if isinstance(req.data, dict) else {}
    content_type = data.get("contentType")
    image = decode_image(data.get("fileData"), content_type)

    try:
        client = openai.OpenAI(timeout=REQUEST_TIMEOUT_SECONDS, max_retries=1)
        return extract_receipt(client, image, content_type)
    except UnreadableReceiptError:
        raise ocr_error(
            https_fn.FunctionsErrorCode.INVALID_ARGUMENT,
            OCRErrorCode.BAD_DOCUMENT,
            "No receipt items found",
        ) from None
    except openai.OpenAIError as error:
        logger.error(
            "OpenAI request failed",
            error_type=type(error).__name__,
            error_code=getattr(error, "code", None),
            request_id=getattr(error, "request_id", None),
        )
        raise map_openai_error(error) from error
    except Exception as error:
        # Last resort, e.g. a truncated answer that does not match the schema
        logger.error("Receipt analysis failed", error_type=type(error).__name__)
        raise ocr_error(
            https_fn.FunctionsErrorCode.INTERNAL,
            OCRErrorCode.INTERNAL_ERROR,
            "Internal server error",
        ) from error
