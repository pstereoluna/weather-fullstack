import unittest
from datetime import date, timedelta
from tempfile import TemporaryDirectory
from unittest.mock import patch

from app import app, init_db


class WeatherTest(unittest.TestCase):
    def setUp(self):
        self.folder = TemporaryDirectory()
        self.old_db = app.config["DATABASE"]
        app.config["DATABASE"] = self.folder.name + "/test.db"
        init_db()
        self.client = app.test_client()

        today = date.today()
        self.days = [(today + timedelta(days=i)).isoformat() for i in range(5)]
        self.city = {"results": [{"name": "Tokyo", "latitude": 35.68, "longitude": 139.69}]}
        self.weather = {
            "current": {"time": self.days[0] + "T12:00", "temperature_2m": 9, "weather_code": 0},
            "daily": {
                "time": self.days,
                "temperature_2m_min": [0, 1, 2, 3, 4],
                "temperature_2m_max": [10, 11, 12, 13, 14],
                "weather_code": [0, 1, 2, 3, 0],
            },
        }
        self.air = {"current": {"us_aqi": 35}}

        api = patch("app.get_json", self.mock_api)
        api.start()
        self.addCleanup(api.stop)

    def mock_api(self, url, **params):
        if url.endswith("/search"):
            return self.city
        if url.endswith("/air-quality"):
            return self.air
        if url.endswith("/forecast"):
            if "start_date" in params:
                first = self.days.index(params["start_date"])
                last = self.days.index(params["end_date"])
                daily = self.weather["daily"]
                return {
                    "current": self.weather["current"],
                    "daily": {key: values[first:last + 1] for key, values in daily.items()},
                }
            return self.weather
        self.fail(f"Unexpected URL {url}")

    def tearDown(self):
        app.config["DATABASE"] = self.old_db
        self.folder.cleanup()

    def test_city(self):
        result = self.client.get("/weather?city=Tokyo").json
        self.assertEqual(result["city"], "Tokyo")
        self.assertEqual(len(result["forecast"]), 5)
        self.assertEqual(result["aqi"], 35)

    def test_location_preview_does_not_save(self):
        result = self.client.post("/preview", json={"lat": 35.68, "lon": 139.69})
        self.assertEqual(result.json["temperature"], 9)
        self.assertEqual(self.client.get("/records").json, [])

    def test_get_coordinates(self):
        result = self.client.get("/weather?lat=35.68&lon=139.69")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json["lat"], 35.68)
        self.assertEqual(self.client.get("/weather?lat=abc&lon=1").status_code, 400)

    def test_custom_dates(self):
        data = {"city": "Tokyo", "start": self.days[1], "end": self.days[2]}
        saved = self.client.post("/records", json=data)
        self.assertEqual(saved.status_code, 201)
        days = [day["date"] for day in saved.json["forecast"]]
        self.assertEqual(days, self.days[1:3])

    def test_invalid_search(self):
        self.assertEqual(self.client.get("/weather?city=").status_code, 400)
        data = {"city": "Tokyo", "start": self.days[2], "end": self.days[0]}
        self.assertEqual(self.client.post("/records", json=data).status_code, 400)

    def test_edit_export_and_delete_record(self):
        saved = self.client.post("/records", json={"city": "Tokyo"}).json
        path = "/records/" + str(saved["id"])
        self.assertEqual(self.client.get("/records").json, [saved])

        self.weather["current"]["temperature_2m"] = 12
        updated = self.client.put(path, json={"city": "Tokyo"}).json
        self.assertEqual(updated["temperature"], 12)
        self.assertEqual(self.client.get("/export").json, [updated])

        self.assertEqual(self.client.delete(path).status_code, 204)
        self.assertEqual(self.client.get("/records").json, [])

    def test_update_missing_record_returns_404(self):
        response = self.client.put("/records/999", json={"city": "Tokyo"})
        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.client.get("/records").json, [])

    def test_missing_aqi_still_returns_weather(self):
        self.air = {}
        response = self.client.get("/weather?city=Tokyo")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json["aqi"])

    def test_failed_refresh_keeps_previous_record(self):
        data = {"city": "Tokyo"}
        saved = self.client.post("/records", json=data).json
        self.weather["daily"]["temperature_2m_max"].pop()
        response = self.client.put(f"/records/{saved['id']}", json=data)
        self.assertEqual(response.status_code, 502)
        self.assertEqual(self.client.get("/records").json, [saved])
