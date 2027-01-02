"""Run with: python -m unittest (from the functions directory)."""

import base64
import unittest
from unittest.mock import MagicMock

import httpx2 as httpx
import openai
from firebase_functions import https_fn

import main
import receipt
from receipt import Receipt, ReceiptItem, build_result, extract_receipt


def make_receipt(items, **fields) -> Receipt:
    defaults = {
        "subtotal": None,
        "tax": None,
        "tax_included_in_prices": False,
        "tip": None,
        "service_charge": None,
        "total": None,
    }
    return Receipt(
        items=[ReceiptItem(name=n, quantity=q, line_total=t) for n, q, t in items],
        **(defaults | fields),
    )


class BuildResultTest(unittest.TestCase):
    def test_price_is_per_unit(self):
        result = build_result(make_receipt([("Cerveza", 2, 10000)], total=10000))
        self.assertEqual(
            result["items"], [{"name": "Cerveza", "price": 5000, "quantity": 2}]
        )
        self.assertTrue(result["summary"]["reconciled"])

    def test_tax_on_top_is_kept(self):
        result = build_result(
            make_receipt([("Burger", 1, 100)], tax=8, tip=20, total=128)
        )
        self.assertEqual(result["summary"]["tax"], 8)
        self.assertTrue(result["summary"]["reconciled"])

    def test_included_tax_is_dropped_even_if_the_model_flag_is_wrong(self):
        result = build_result(
            make_receipt([("Ajiaco", 1, 54000)], tax=4000, tip=5000, total=59000)
        )
        self.assertIsNone(result["summary"]["tax"])
        self.assertTrue(result["summary"]["reconciled"])

    def test_mismatch_is_not_reconciled(self):
        result = build_result(make_receipt([("Ajiaco", 1, 28000)], total=45000))
        self.assertFalse(result["summary"]["reconciled"])

    def test_missing_total_is_not_reconciled(self):
        result = build_result(make_receipt([("Ajiaco", 1, 28000)]))
        self.assertFalse(result["summary"]["reconciled"])

    def test_free_lines_are_skipped_and_bad_quantities_become_one(self):
        result = build_result(
            make_receipt([("Sin cebolla", 1, 0), ("Queso", 0, 9000)], total=9000)
        )
        self.assertEqual(
            result["items"], [{"name": "Queso", "price": 9000, "quantity": 1}]
        )


class ExtractReceiptTest(unittest.TestCase):
    good = make_receipt([("Ajiaco", 1, 28000)], total=28000)
    bad = make_receipt([("Ajiaco", 1, 2800)], total=28000)

    def extract(self, *readings):
        """Run extract_receipt with canned readings; returns (result, models used)."""
        client = MagicMock()
        client.with_options.return_value = client
        client.responses.parse.side_effect = [
            r if isinstance(r, Exception) else MagicMock(output_parsed=r)
            for r in readings
        ]
        result = extract_receipt(client, b"img", "image/jpeg")
        return result, [
            c.kwargs["model"] for c in client.responses.parse.call_args_list
        ]

    def test_no_fallback_when_it_adds_up(self):
        _, models = self.extract(self.good)
        self.assertEqual(models, [receipt.PRIMARY_MODEL])

    def test_fallback_when_it_does_not_add_up(self):
        result, models = self.extract(self.bad, self.good)
        self.assertEqual(models, [receipt.PRIMARY_MODEL, receipt.FALLBACK_MODEL])
        self.assertTrue(result["summary"]["reconciled"])

    def test_first_reading_survives_a_failed_fallback(self):
        result, _ = self.extract(self.bad, openai.OpenAIError("down"))
        self.assertEqual(result["items"][0]["price"], 2800)
        self.assertFalse(result["summary"]["reconciled"])

    def test_refusal_or_empty_receipt_is_unreadable(self):
        for reading in (None, make_receipt([])):
            with self.assertRaises(receipt.UnreadableReceiptError):
                self.extract(reading)


class ErrorTest(unittest.TestCase):
    def assert_error(self, error, error_code, retryable):
        self.assertEqual(
            error.details, {"errorCode": error_code, "retryable": retryable}
        )

    def test_rejects_bad_payloads(self):
        big = base64.b64encode(b"x" * (main.MAX_FILE_SIZE + 1)).decode()
        for data, content_type, code in (
            ("aGk=", "image/heic", "UNSUPPORTED_FORMAT"),
            (None, "image/png", "BAD_DOCUMENT"),
            ("%%%", "image/png", "BAD_DOCUMENT"),
            ("", "image/png", "BAD_DOCUMENT"),
            (big, "image/png", "DOCUMENT_TOO_LARGE"),
        ):
            with self.subTest(code=code), self.assertRaises(https_fn.HttpsError) as ctx:
                main.decode_image(data, content_type)
            self.assert_error(ctx.exception, code, False)

    def test_maps_openai_errors(self):
        request = httpx.Request("POST", "https://api.openai.com/v1/responses")

        def status_error(cls, status, code):
            response = httpx.Response(status, request=request)
            return cls("x", response=response, body={"code": code})

        for error, code, retryable in (
            (status_error(openai.RateLimitError, 429, "rate"), "RATE_LIMITED", True),
            (
                status_error(openai.RateLimitError, 429, "insufficient_quota"),
                "SERVICE_ERROR",
                False,
            ),
            (openai.APITimeoutError(request=request), "SERVICE_BUSY", True),
            (
                status_error(openai.BadRequestError, 400, "invalid_image_format"),
                "BAD_DOCUMENT",
                False,
            ),
            (
                status_error(openai.AuthenticationError, 401, "invalid_api_key"),
                "INTERNAL_ERROR",
                False,
            ),
        ):
            with self.subTest(code=code):
                self.assert_error(main.map_openai_error(error), code, retryable)


if __name__ == "__main__":
    unittest.main()
