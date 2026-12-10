from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app import health
from app.main import app

client = TestClient(app)


def test_liveness_independent_of_database():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readiness_success(monkeypatch):
    monkeypatch.setattr(health, "check_database", lambda: None)
    assert client.get("/api/ready").json() == {"status": "ready"}


def test_readiness_failure(monkeypatch):
    def fail():
        raise OperationalError(None, None, Exception("sensitive detail"))

    monkeypatch.setattr(health, "check_database", fail)
    response = client.get("/api/ready")
    assert response.status_code == 503
    assert response.json()["error"]["message"] == "Database connection unavailable."


def test_unknown_route():
    response = client.get("/api/missing")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "http_404"
