import { useWindowDimensions } from 'react-native';

/**
 * Cap for pieces that should stay compact on a wide browser window even
 * though the page itself fills it — the floating tab bar and forms.
 */
export const MAX_CONTENT_WIDTH = 720;

/**
 * Width the app's content gets. The app fills the whole window on every
 * platform (see AppFrame), so this is simply the window width; screens use
 * it to pick how many grid columns to show.
 */
export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  return width;
}
