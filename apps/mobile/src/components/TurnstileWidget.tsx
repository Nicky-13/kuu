// Metro always prefers TurnstileWidget.native.tsx / TurnstileWidget.web.tsx
// over this file for an actual app bundle (ios/android/web all have a more
// specific match) — this bare file exists only so `tsc`, which doesn't do
// per-platform resolution, has something to resolve `./TurnstileWidget` to.
export * from './TurnstileWidget.native';
