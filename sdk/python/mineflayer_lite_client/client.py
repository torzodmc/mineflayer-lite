"""Zero-external-dependency Python 3.10+ client for the mineflayer-lite DaemonServer."""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Optional


class DaemonClientError(RuntimeError):
    """Raised when the mineflayer-lite daemon returns an HTTP error."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(f"HTTP {status}: {message}")
        self.status = status
        self.message = message


class MineflayerLiteClient:
    """Synchronous stdlib client for the mineflayer-lite HTTP REST API."""

    def __init__(
        self,
        base_url: str,
        auth_token: Optional[str] = None,
        timeout_sec: float = 30.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.auth_token = auth_token
        self.timeout_sec = timeout_sec

    def _request(
        self,
        method: str,
        path: str,
        body: Optional[dict[str, Any]] = None,
        expect_json: bool = True,
    ) -> Any:
        url = f"{self.base_url}{path}"
        headers: dict[str, str] = {}
        if self.auth_token:
            headers["Authorization"] = f"Bearer {self.auth_token}"
        data: Optional[bytes] = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if expect_json else raw
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            raise DaemonClientError(exc.code, err_body) from exc

    def health(self) -> dict[str, Any]:
        return self._request("GET", "/health")

    def metrics(self) -> str:
        return self._request("GET", "/metrics", expect_json=False)

    def list_bots(self) -> list[dict[str, Any]]:
        return self._request("GET", "/api/v1/bots")

    def connect_bot(
        self,
        *,
        host: str,
        username: str,
        version: str = "1.21.4",
        port: int = 25565,
        auth: str = "offline",
        bot_id: Optional[str] = None,
        proxy_uri: Optional[str] = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "host": host,
            "port": port,
            "username": username,
            "version": version,
            "auth": auth,
        }
        if bot_id is not None:
            payload["botId"] = bot_id
        if proxy_uri is not None:
            payload["proxyUri"] = proxy_uri
        return self._request("POST", "/api/v1/bots", payload)

    def disconnect_bot(self, bot_id: str) -> dict[str, Any]:
        return self._request("DELETE", f"/api/v1/bots/{urllib.parse.quote(bot_id, safe='')}")

    def send_chat(self, bot_id: str, message: str) -> dict[str, Any]:
        return self._request(
            "POST",
            f"/api/v1/bots/{urllib.parse.quote(bot_id, safe='')}/chat",
            {"message": message},
        )

    def get_ui(self, bot_id: str) -> dict[str, Any]:
        return self._request("GET", f"/api/v1/bots/{urllib.parse.quote(bot_id, safe='')}/ui")

    def get_radar(self, bot_id: str, radius: Optional[float] = None) -> list[dict[str, Any]]:
        suffix = f"?radius={radius}" if radius is not None else ""
        return self._request("GET", f"/api/v1/bots/{urllib.parse.quote(bot_id, safe='')}/radar{suffix}")

    def submit_task(
        self,
        bot_id: str,
        file_url: str,
        export_name: Optional[str] = None,
        args: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        ref: dict[str, Any] = {"fileUrl": file_url}
        if export_name is not None:
            ref["exportName"] = export_name
        return self._request(
            "POST",
            f"/api/v1/bots/{urllib.parse.quote(bot_id, safe='')}/tasks",
            {"ref": ref, "args": args or {}},
        )

    def query_pois(
        self,
        *,
        dimension: str = "minecraft:overworld",
        category: Optional[str] = None,
        x: float = 0.0,
        y: float = 64.0,
        z: float = 0.0,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        params: dict[str, Any] = {"dimension": dimension, "x": x, "y": y, "z": z, "limit": limit}
        if category:
            params["category"] = category
        qs = urllib.parse.urlencode(params)
        return self._request("GET", f"/api/v1/world/pois?{qs}")
