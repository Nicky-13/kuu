import { Alert, Platform } from 'react-native';

export interface AlertButton {
  text?: string;
  onPress?: (value?: string) => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export interface WebAlertRequest {
  title?: string;
  message?: string;
  buttons?: AlertButton[];
}

type Listener = (request: WebAlertRequest | null) => void;

let currentRequest: WebAlertRequest | null = null;
let listeners: Listener[] = [];

function notify() {
  for (const listener of listeners) listener(currentRequest);
}

/** Used only by WebAlertHost, which renders the actual modal on web. */
export function subscribeWebAlert(listener: Listener): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function dismissWebAlert() {
  currentRequest = null;
  notify();
}

/**
 * Drop-in replacement for React Native's Alert.alert that also works on
 * web — Alert.alert is a native-only API and silently does nothing in a
 * browser, which would make every confirmation/error dialog in this app
 * (there are dozens) invisible on the web build. Same signature as
 * Alert.alert, so call sites only need to change the import.
 */
export function alert(title?: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS !== 'web') {
    Alert.alert(title ?? '', message, buttons);
    return;
  }
  currentRequest = { title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] };
  notify();
}
