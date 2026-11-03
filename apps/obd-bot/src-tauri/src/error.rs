use axum::{
    body::Bytes,
    extract::{FromRequest, Request},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use obd_bot_core::EngineError;
use serde::de::DeserializeOwned;
use serde_json::{json, Value};

#[derive(Debug)]
pub(crate) struct ApiError {
    pub status: StatusCode,
    pub code: String,
    pub message: String,
}

impl ApiError {
    pub fn new(status: StatusCode, code: &str, message: impl Into<String>) -> Self {
        Self {
            status,
            code: code.to_owned(),
            message: message.into(),
        }
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, "invalid_input", message)
    }

    pub fn unavailable(message: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_IMPLEMENTED, "unavailable", message)
    }

    pub fn policy_denied(message: impl Into<String>) -> Self {
        Self::new(StatusCode::FORBIDDEN, "policy_denied", message)
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_FOUND, "not_found", message)
    }
}

impl From<EngineError> for ApiError {
    fn from(error: EngineError) -> Self {
        let code = serde_json::to_value(error.code)
            .ok()
            .and_then(|value| value.as_str().map(str::to_owned))
            .unwrap_or_else(|| "engine_error".to_owned());
        let status = match code.as_str() {
            "invalid_input" => StatusCode::BAD_REQUEST,
            "unavailable" => StatusCode::SERVICE_UNAVAILABLE,
            "unsupported" => StatusCode::NOT_IMPLEMENTED,
            "disconnected" | "busy" => StatusCode::CONFLICT,
            "timeout" => StatusCode::GATEWAY_TIMEOUT,
            "decode_failure" => StatusCode::BAD_GATEWAY,
            "policy_denied" => StatusCode::FORBIDDEN,
            "not_found" => StatusCode::NOT_FOUND,
            _ => StatusCode::INTERNAL_SERVER_ERROR,
        };
        Self::new(status, &code, error.message)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let status = match self.code.as_str() {
            "unsupported" | "unavailable" | "disconnected" | "policy_denied" | "retired" => {
                self.code.as_str()
            }
            _ => "error",
        };
        (
            self.status,
            Json(json!({
                "code": self.code,
                "message": self.message,
                "error": self.message,
                "status": status,
                "runtime": "rust"
            })),
        )
            .into_response()
    }
}

pub(crate) struct ApiJson<T>(pub T);

impl<S, T> FromRequest<S> for ApiJson<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, Self::Rejection> {
        let is_json = request
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .is_some_and(|value| {
                value
                    .split(';')
                    .next()
                    .is_some_and(|kind| kind.trim().eq_ignore_ascii_case("application/json"))
            });
        let body = Bytes::from_request(request, state).await.map_err(|error| {
            ApiError::new(error.status(), "invalid_input", "Request body is too large")
        })?;
        if !body.is_empty() && !is_json {
            return Err(ApiError::new(
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
                "invalid_input",
                "Non-empty request bodies must use application/json",
            ));
        }
        let value: Value = if body.is_empty() {
            json!({})
        } else {
            serde_json::from_slice(&body)
                .map_err(|error| ApiError::invalid(format!("Invalid JSON: {error}")))?
        };
        if !value.is_object() {
            return Err(ApiError::invalid("Request body must be a JSON object"));
        }
        serde_json::from_value(value)
            .map(Self)
            .map_err(|error| ApiError::invalid(format!("Invalid request: {error}")))
    }
}
