# Webview options for Kotlin Multiplatform on Linux desktop and Android

Type: research
Status: resolved

## Question

Which webview components can a Kotlin Multiplatform (Compose Multiplatform) app embed on Linux desktop and Android to show third-party online translator sites (Google, Yandex and others) as a real webview, not an iframe, so they load correctly? For each option: platform support, Compose integration, ability to load sites that forbid framing, cookie and mobile user-agent control, bundle size, maturity, licensing. Cite primary sources.

## Research

Findings: branch `research/kmp-webview` (commit `e813560`), file `.scratch/mvp/research/kmp-webview.md`. Throwaway branch, never merged.

## Answer

A real top-level webview is available on both targets, but through different engines: the system Android WebView on Android and JCEF (Chromium) on Linux desktop. There is no official Compose WebView and no maintained cross-platform wrapper. Detail, comparison table, and primary sources: the findings file linked under Research.

- Framing: `X-Frame-Options` and CSP `frame-ancestors` govern only `<frame>`, `<iframe>`, `<embed>` and `<object>`, so a translator loaded as the webview's top-level document is not blocked by them. Bot detection, consent walls and login are not covered by this and need a prototype.
- Android: `android.webkit.WebView` (system Chromium component, nothing added to the APK) in Compose `AndroidView`, plus `androidx.webkit`. JavaScript and DOM storage are off by default; a `WebViewClient` keeps links inside the view; `setUserAgentString` per view; `CookieManager` is an app-wide singleton. The Accompanist WebView wrapper is deprecated.
- Linux desktop: JCEF, the only maintained Chromium engine that embeds into Swing/Compose, hosted in `SwingPanel` (always layered above Compose content). Shipped either as JetBrains Runtime "with JCEF" (about 156 MB compressed over plain JBR, measured) or as jcefmaven natives (about 100 MB per platform bundle, or a first-run download). User agent is global (`CefSettings.user_agent`) or a per-request header rewrite; cookies via `CefCookieManager`, persistence needs `cache_path`. Licenses: BSD-3 (CEF/JCEF), Apache-2.0 (jcefmaven), GPLv2 with Classpath Exception (JBR).
- compose-webview-multiplatform: one composable over Android WebView and desktop KCEF, but KCEF was archived on 2025-10-28 and the wrapper's last release is 2.0.3 (2025-08-30). A thin own `expect`/`actual` composable over Android WebView and JCEF is the alternative.
- JavaFX WebView (WebKit) has only an undocumented `JFXPanel`-in-`SwingPanel` path; WebKitGTK has no Compose/Swing embedding at all. Neither is viable without a prototype.

Open uncertainties (listed in the findings): whether Google, Yandex and other translators serve a working mobile layout inside desktop JCEF with a mobile UA; whether a header-only UA override is enough or a global switch or separate request contexts are needed; how `SwingPanel` z-order affects pop-ups over the webview on Linux; the status of the official Compose WebView request; Chromium redistribution obligations and Flatpak/AppImage packaging; JavaFX WebView cookies; whether jcefmaven's runtime download is acceptable.
