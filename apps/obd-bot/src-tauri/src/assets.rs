use axum::{
    body::Body,
    http::{header, Method, StatusCode, Uri},
    response::{IntoResponse, Response},
};
use rust_embed::RustEmbed;

use crate::error::ApiError;

#[derive(RustEmbed)]
#[folder = "../../../darbot_tuner/web_app/"]
#[exclude = "*.md"]
#[exclude = ".*"]
struct DashboardAssets;

pub(crate) fn reference_catalog() -> Result<serde_json::Value, ApiError> {
    let file = DashboardAssets::get("reference/canbus.json").ok_or_else(|| {
        ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "asset_missing",
            "The embedded CAN reference catalog is missing",
        )
    })?;
    serde_json::from_slice(&file.data).map_err(|error| {
        ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "asset_invalid",
            format!("The embedded CAN reference catalog is invalid: {error}"),
        )
    })
}

fn asset_key(path: &str) -> Option<&str> {
    if path.contains('\\')
        || path.contains('%')
        || path.split('/').any(|part| matches!(part, "." | ".."))
    {
        return None;
    }
    match path {
        "/" | "/index.html" => Some("index.html"),
        "/reference/canbus" | "/reference/canbus.html" => Some("reference/canbus.html"),
        "/reference/canbus/data" | "/reference/canbus.json" => Some("reference/canbus.json"),
        path if path.starts_with("/static/") => {
            let extension = path.rsplit('.').next()?;
            if matches!(
                extension,
                "js" | "css" | "svg" | "png" | "woff" | "woff2" | "ico"
            ) {
                Some(&path[1..])
            } else {
                None
            }
        }
        _ => None,
    }
}

pub(crate) async fn serve(method: Method, uri: Uri) -> Result<Response, ApiError> {
    if method != Method::GET && method != Method::HEAD {
        return Err(ApiError::new(
            StatusCode::METHOD_NOT_ALLOWED,
            "unsupported",
            "This route is not a supported native API operation",
        ));
    }
    let key = asset_key(uri.path()).ok_or_else(|| ApiError::not_found("Route not found"))?;
    let file =
        DashboardAssets::get(key).ok_or_else(|| ApiError::not_found("Embedded asset not found"))?;
    let content_type = mime_guess::from_path(key).first_or_octet_stream();
    let body = if method == Method::HEAD {
        Body::empty()
    } else {
        Body::from(file.data.into_owned())
    };
    Ok((
        [
            (header::CONTENT_TYPE, content_type.as_ref()),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        body,
    )
        .into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_paths_are_confined_to_dashboard_resources() {
        for path in [
            "/../Cargo.toml",
            "/static/../index.html",
            "/static/%2e%2e/Cargo.toml",
            "/static\\script.js",
            "/api/v1/missing",
            "/assets/README.md",
            "/static/script.js.map",
        ] {
            assert!(asset_key(path).is_none(), "{path}");
        }
        assert_eq!(asset_key("/static/script.js"), Some("static/script.js"));
        assert!(DashboardAssets::get("index.html").is_some());
        assert!(reference_catalog().is_ok());
    }
}
