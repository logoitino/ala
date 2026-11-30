/** Home and Local distinguish failed searches from real zero matches and expose the current retry action. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeSearchOverlay } from '@/components/Reels/HomeSearchOverlay';
import { SearchResultsOverlay } from '@/components/Local/SearchResultsOverlay';
let mockError: string | null = 'Search is unavailable. Please try again.';
const mockRetry = jest.fn();
jest.mock('@/hooks/useLocalSearch', () => ({
  useLocalSearch: () => ({ hits: [], loading: false, error: mockError, retry: mockRetry }),
  useRecentLocalSearches: () => ({ recent: [], remember: jest.fn(), clearRecent: jest.fn() }),
}));
jest.mock('@expo/vector-icons/Ionicons', () => 'Ionicons');
jest.mock('@/components/UI/FilterPills', () => ({ FilterPills: () => null }));
jest.mock('@/components/UI/MenuChrome', () => ({ MenuBackdrop: () => null }));
jest.mock('@/components/UI/SheetHandle', () => ({ SheetHandle: () => null }));
jest.mock('@/components/UI/AnimatedButton', () => ({ AnimatedButton: (props: unknown) => {
  const { Pressable } = require('react-native'); return <Pressable accessibilityRole="button" {...props as object} />;
} }));
beforeEach(() => { mockError = 'Search is unavailable. Please try again.'; mockRetry.mockReset(); });
const views = [
  ['Home', () => <HomeSearchOverlay open query="Kaleo" clips={[]} onApplyQuery={jest.fn()} onClose={jest.fn()} onSelectAthlete={jest.fn()} onSelectClip={jest.fn()} />, 'No clips or athletes match that yet.'],
  ['Local', () => <SearchResultsOverlay searchQuery="Kaleo" onApplyQuery={jest.fn()} onSelectAthlete={jest.fn()} onSelectSchool={jest.fn()} onSelectBooster={jest.fn()} />, 'No matches'],
] as const;
it.each(views)('%s renders safe failure and retry instead of a false empty result', async (label, view, empty) => {
  await render(view());
  expect(screen.getByText(mockError!)).toBeTruthy();
  expect(screen.queryByText(empty)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: `Retry ${label} search` }));
  expect(mockRetry).toHaveBeenCalledTimes(1);
});
it.each(views)('%s keeps a real zero-result state distinct', async (_label, view, empty) => {
  mockError = null;
  await render(view());
  expect(screen.getByText(empty)).toBeTruthy();
  expect(screen.queryByText('Retry')).toBeNull();
});
