import { View } from 'react-native';
import WebView from 'react-native-webview';

export interface TurnstileWidgetProps {
  siteKey: string;
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: () => void;
}

const WIDGET_HEIGHT = 70;

/** Cloudflare doesn't ship a native Turnstile SDK, so this hosts the same
 * widget Cloudflare's web snippet renders inside a WebView, and relays the
 * token back out via postMessage. See TurnstileWidget.web.tsx for the direct
 * DOM version used when the app itself is running in a browser. */
export function TurnstileWidget({ siteKey, onVerify, onExpire, onError }: TurnstileWidgetProps) {
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    html, body { margin: 0; padding: 0; background: transparent; display: flex; justify-content: center; }
  </style>
</head>
<body>
  <div id="widget"></div>
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  <script>
    window.onloadTurnstileCallback = function () {
      turnstile.render('#widget', {
        sitekey: '${siteKey}',
        callback: function (token) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'verify', token: token }));
        },
        'expired-callback': function () {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'expire' }));
        },
        'error-callback': function () {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error' }));
        }
      });
    };
    window.onload = window.onloadTurnstileCallback;
  </script>
</body>
</html>`;

  return (
    <View style={{ height: WIDGET_HEIGHT, width: '100%' }}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={{ backgroundColor: 'transparent' }}
        scrollEnabled={false}
        onMessage={(event) => {
          try {
            const payload = JSON.parse(event.nativeEvent.data) as { type: string; token?: string };
            if (payload.type === 'verify' && payload.token) onVerify(payload.token);
            else if (payload.type === 'expire') onExpire?.();
            else if (payload.type === 'error') onError?.();
          } catch {
            onError?.();
          }
        }}
        onError={() => onError?.()}
      />
    </View>
  );
}
