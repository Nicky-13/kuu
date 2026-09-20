import { useWindowDimensions } from 'react-native';

/** Max width of the app column — matches AppFrame's cap on web. */
export const MAX_CONTENT_WIDTH = 720;

/**
 * Width the app's content actually gets: the full window on a phone, capped
 * at MAX_CONTENT_WIDTH on a wide browser window (AppFrame centres a column
 * there). Screens use this to pick how many grid columns to show.
 */
export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  return Math.min(width, MAX_CONTENT_WIDTH);
}
