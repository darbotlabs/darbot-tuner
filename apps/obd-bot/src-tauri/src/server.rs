use std::{
    net::SocketAddr,
    sync::{Arc, RwLock},
    time::Duration,
};

use axum::{
    extract::{DefaultBodyLimit, Request, State},
    http::{header, HeaderMap, HeaderValue, Method, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Utc};
use obd_bot_core::{AdapterDescriptor, EngineError, ObdBot, SignalDefinition};
use serde_json::json;
use tokio::sync::Semaphore;
use tower_http::{limit::RequestBodyLimitLayer, trace::TraceLayer};

use crate::{api, assets, compat, error::ApiError};

const MAX_REQUEST_BYTES: usize = 64 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(60);
const CSP: &str = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

#[derive(Clone)]
pub struct AppState {
    pub origin: String,
    pub address: SocketAddr,
    pub headless: bool,
    pub started_at: DateTime<Utc>,
    pub(crate) definitions: Arc<Vec<SignalDefinition>>,
    pub(crate) adapters: Arc<RwLock<Vec<AdapterDescriptor>>>,
    pub(crate) logging_profile: Arc<RwLock<String>>,
    engine: Arc<ObdBot>,
    operations: Arc<Semaphore>,
}

impl AppState {
    pub fn new(engine: Arc<ObdBot>, address: SocketAddr, headless: bool) -> Self {
        assert!(address.ip().is_loopback(), "OBD Bot only serves loopback");
        Self {
            origin: format!("http://{address}"),
            address,
            headless,
            started_at: Utc::now(),
            definitions: Arc::new(engine.signal_definitions()),
            adapters: Arc::new(RwLock::new(Vec::new())),
            logging_profile: Arc::new(RwLock::new("live".to_owned())),
            engine,
            operations: Arc::new(Semaphore::new(4)),
        }
    }

    pub(crate) async fn read<T, F>(&self, read: F) -> Result<T, ApiError>
    where
        T: Send + 'static,
        F: FnOnce(&ObdBot) -> T + Send + 'static,
    {
        let engine = self.engine.clone();
        tokio::task::spawn_blocking(move || read(&engine))
            .await
            .map_err(|error| {
                tracing::error!(%error, "Native cached read worker failed");
                ApiError::new(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "worker_failure",
                    "The native read worker failed; inspect the service log",
                )
            })
    }

    pub(crate) async fn operate<T, F>(&self, operation: F) -> Result<T, ApiError>
    where
        T: Send + 'static,
        F: FnOnce(&ObdBot) -> Result<T, EngineError> + Send + 'static,
    {
        let permit = self.operations.clone().try_acquire_owned().map_err(|_| {
            ApiError::new(
                StatusCode::TOO_MANY_REQUESTS,
                "busy",
                "Native operations are busy; wait for the pending operation before retrying",
            )
        })?;
        let engine = self.engine.clone();
        tokio::task::spawn_blocking(move || {
            let _permit = permit;
            operation(&engine)
        })
        .await
        .map_err(|error| {
            tracing::error!(%error, "Native operation worker failed");
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "worker_failure",
                "The native operation worker failed; inspect the service log",
            )
        })?
        .map_err(ApiError::from)
    }

    pub(crate) async fn discover_adapters(&self) -> Result<Vec<AdapterDescriptor>, ApiError> {
        let adapters = self.operate(|engine| engine.discover_adapters()).await?;
        *self.adapters.write().map_err(|_| {
            ApiError::new(
                StatusCode::INTERNAL_SERVER_ERROR,
                "cache_failure",
                "Adapter discovery cache is unavailable",
            )
        })? = adapters.clone();
        Ok(adapters)
    }

    pub(crate) fn adapter_cache(&self) -> Vec<AdapterDescriptor> {
        self.adapters
            .read()
            .map(|adapters| adapters.clone())
            .unwrap_or_default()
    }
}

pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .merge(api::routes())
        .merge(compat::routes())
        .fallback(assets::serve)
        .method_not_allowed_fallback(|| async {
            ApiError::new(
                StatusCode::METHOD_NOT_ALLOWED,
                "unsupported",
                "The requested HTTP method is not supported on this route",
            )
        })
        .layer(DefaultBodyLimit::max(MAX_REQUEST_BYTES))
        .layer(RequestBodyLimitLayer::new(MAX_REQUEST_BYTES))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            protect_loopback,
        ))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

async fn health(State(state): State<AppState>) -> Result<Json<serde_json::Value>, ApiError> {
    let connection = state.read(|engine| engine.connection_status()).await?;
    Ok(Json(json!({
        "status": "healthy",
        "service_health": "listening",
        "service": "Darbot Tuner",
        "engine": "OBD Bot",
        "runtime": "rust",
        "desktop": "tauri",
        "desktop_enabled": cfg!(feature = "desktop"),
        "mode": if state.headless { "headless" } else { "desktop" },
        "version": env!("CARGO_PKG_VERSION"),
        "process_id": std::process::id(),
        "url": state.origin,
        "started_at": state.started_at,
        "timestamp": Utc::now(),
        "vehicle_connected": connection.vehicle_connected,
        "connection": connection,
        "vehicle_health": {
            "connected": connection.vehicle_connected,
            "state": connection.state,
            "error": connection.error
        }
    })))
}

fn validate_request(method: &Method, headers: &HeaderMap, port: u16) -> Result<(), ApiError> {
    let host = headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| ApiError::policy_denied("A loopback Host header is required"))?;
    let host = host.to_ascii_lowercase();
    if host != format!("127.0.0.1:{port}") && host != format!("localhost:{port}") {
        return Err(ApiError::policy_denied(
            "Host must match this service's loopback address and bound port",
        ));
    }
    if !matches!(*method, Method::GET | Method::HEAD | Method::OPTIONS) {
        if let Some(origin) = headers.get(header::ORIGIN) {
            let origin = origin
                .to_str()
                .map_err(|_| ApiError::policy_denied("Invalid request Origin"))?;
            if origin != format!("http://{host}") {
                return Err(ApiError::policy_denied(
                    "Cross-origin native state changes are not permitted",
                ));
            }
        }
        if headers
            .get("sec-fetch-site")
            .and_then(|value| value.to_str().ok())
            .is_some_and(|site| site != "same-origin" && site != "none")
        {
            return Err(ApiError::policy_denied(
                "Cross-site native state changes are not permitted",
            ));
        }
    }
    Ok(())
}

async fn protect_loopback(State(state): State<AppState>, request: Request, next: Next) -> Response {
    let is_api = request.uri().path().starts_with("/api/") || request.uri().path() == "/health";
    let response = match validate_request(request.method(), request.headers(), state.address.port()) {
        Err(error) => error.into_response(),
        Ok(()) => match tokio::time::timeout(REQUEST_TIMEOUT, next.run(request)).await {
            Ok(response) if response.status() == StatusCode::PAYLOAD_TOO_LARGE => ApiError::new(
                StatusCode::PAYLOAD_TOO_LARGE,
                "invalid_input",
                "Request bodies are limited to 64 KiB",
            )
            .into_response(),
            Ok(response) => response,
            Err(_) => ApiError::new(
                StatusCode::GATEWAY_TIMEOUT,
                "timeout",
                "The native request exceeded its deadline; do not automatically retry vehicle operations",
            )
            .into_response(),
        },
    };
    let mut response = response;
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(CSP),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    headers.insert(
        "cross-origin-resource-policy",
        HeaderValue::from_static("same-origin"),
    );
    if is_api {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::Request as HttpRequest,
    };
    use tower::ServiceExt;

    #[test]
    fn origin_guard_applies_to_delete_and_post() {
        let mut headers = HeaderMap::new();
        headers.insert(header::HOST, HeaderValue::from_static("127.0.0.1:8766"));
        headers.insert(
            header::ORIGIN,
            HeaderValue::from_static("https://untrusted.invalid"),
        );
        for method in [Method::POST, Method::DELETE, Method::PUT, Method::PATCH] {
            assert!(validate_request(&method, &headers, 8766).is_err());
        }
        headers.insert(
            header::ORIGIN,
            HeaderValue::from_static("http://127.0.0.1:8766"),
        );
        assert!(validate_request(&Method::DELETE, &headers, 8766).is_ok());
        headers.remove(header::ORIGIN);
        assert!(validate_request(&Method::POST, &headers, 8766).is_ok());
        headers.insert(
            header::HOST,
            HeaderValue::from_static("attacker.invalid:8766"),
        );
        assert!(validate_request(&Method::GET, &headers, 8766).is_err());
        headers.insert(header::HOST, HeaderValue::from_static("127.0.0.1:80"));
        assert!(validate_request(&Method::GET, &headers, 8766).is_err());
    }

    #[tokio::test]
    async fn native_routes_are_typed_and_protected_without_opening_vehicle_hardware() {
        let directory = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("test-data")
            .join(format!("http-boundary-{}", std::process::id()));
        struct Cleanup(std::path::PathBuf);
        impl Drop for Cleanup {
            fn drop(&mut self) {
                let _ = std::fs::remove_dir_all(&self.0);
                if let Some(parent) = self.0.parent() {
                    let _ = std::fs::remove_dir(parent);
                }
            }
        }
        let _cleanup = Cleanup(directory.clone());
        let engine = Arc::new(ObdBot::new(directory).expect("native engine data directory"));
        let app = router(AppState::new(
            engine,
            "127.0.0.1:8766".parse().unwrap(),
            true,
        ));
        let request = |method: &str, path: &str, body: Body| {
            HttpRequest::builder()
                .method(method)
                .uri(path)
                .header(header::HOST, "127.0.0.1:8766")
                .header(header::CONTENT_TYPE, "application/json")
                .body(body)
                .unwrap()
        };
        for path in [
            "/health",
            "/api/v1/signals",
            "/api/v1/snapshot",
            "/api/v1/recordings/status",
            "/api/telemetry/snapshot",
        ] {
            let response = app
                .clone()
                .oneshot(request("GET", path, Body::empty()))
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::OK, "{path}");
            assert!(!response
                .headers()
                .contains_key(header::ACCESS_CONTROL_ALLOW_ORIGIN));
            let body = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
            let value: serde_json::Value = serde_json::from_slice(&body).unwrap();
            match path {
                "/health" => {
                    assert_eq!(value["runtime"], "rust");
                    assert_eq!(value["service"], "Darbot Tuner");
                    assert_eq!(value["vehicle_connected"], false);
                }
                "/api/v1/signals" => assert!(value.is_array()),
                "/api/v1/recordings/status" => assert_eq!(value["recording"], false),
                "/api/v1/snapshot" => assert_eq!(value["schema_version"], "2.0"),
                _ => assert_eq!(value["schema_version"], "1.0"),
            }
        }
        let response = app
            .clone()
            .oneshot(request("POST", "/api/v1/recordings/stop", Body::from("{}")))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let response = app
            .clone()
            .oneshot(request("GET", "/api/v1/recordings/stop", Body::empty()))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
        let mut cross_origin = request("DELETE", "/api/v1/connection", Body::empty());
        cross_origin.headers_mut().insert(
            header::ORIGIN,
            HeaderValue::from_static("https://untrusted.invalid"),
        );
        assert_eq!(
            app.clone().oneshot(cross_origin).await.unwrap().status(),
            StatusCode::FORBIDDEN
        );
        for (path, body, expected) in [
            ("/api/connect", "[]", StatusCode::BAD_REQUEST),
            (
                "/api/command",
                "{\"command\":\"CLEAR_DTC\",\"confirmed\":true}",
                StatusCode::FORBIDDEN,
            ),
            (
                "/api/command",
                "{\"command\":\"04\"}",
                StatusCode::NOT_IMPLEMENTED,
            ),
            ("/api/tools/launch", "{}", StatusCode::NOT_IMPLEMENTED),
            (
                "/api/telemetry/log/start",
                "{\"interval\":1}",
                StatusCode::CONFLICT,
            ),
            ("/api/canbus/inject", "{}", StatusCode::FORBIDDEN),
            ("/api/holley/send", "{}", StatusCode::FORBIDDEN),
        ] {
            assert_eq!(
                app.clone()
                    .oneshot(request("POST", path, Body::from(body)))
                    .await
                    .unwrap()
                    .status(),
                expected,
                "{path}"
            );
        }
        let response = app
            .clone()
            .oneshot(request(
                "POST",
                "/api/connect",
                Body::from("a".repeat(MAX_REQUEST_BYTES + 1)),
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
        let response = app
            .oneshot(request("GET", "/api/v1/not-a-route", Body::empty()))
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }
}
