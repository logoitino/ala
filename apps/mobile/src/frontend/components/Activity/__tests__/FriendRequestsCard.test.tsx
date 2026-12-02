/** UX-22 preserves complete sender identity and existing response/locking behavior in compact Activity rows. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { FriendRequestsCard } from '../FriendRequestsCard';
import { fetchMyFriends, respondFriend, type FriendRow } from '@/lib/privacy';
jest.mock('@/lib/privacy', () => ({ fetchMyFriends: jest.fn(), respondFriend: jest.fn() }));
const read = jest.mocked(fetchMyFriends), respond = jest.mocked(respondFriend);
const names = ['Synthetic teammate with a long matching prefix Alpha', 'Synthetic teammate with a long matching prefix Beta'];
const rows: FriendRow[] = names.map((name, index) => ({ requestId: `request-${index}`, profileId: `profile-${index}`, name, username: null, avatarUrl: null, status: 'incoming', since: '2026-11-30' }));
beforeEach(() => { read.mockReset().mockResolvedValue(rows); respond.mockReset().mockResolvedValue(undefined); });
it('keeps long near-collision names complete above44pt response controls', async () => {
  await render(<FriendRequestsCard />);
  await waitFor(() => expect(screen.getByText(names[0])).toBeTruthy());
  for (const name of names) {
    const title = screen.getByText(name);
    expect(title.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(title.props.style).flexBasis).toBe('100%');
    for (const action of ['Accept', 'Decline']) {
      const button = screen.getByRole('button', { name: `${action} ${name}` });
      const box = StyleSheet.flatten(button.props.style);
      expect(box.minHeight).toBeGreaterThanOrEqual(44);
      expect(box.minWidth).toBeGreaterThanOrEqual(44);
    }
  }
});
it('retains the correct decline request and removes only that row', async () => {
  await render(<FriendRequestsCard />);
  await waitFor(() => expect(screen.getByText(names[1])).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: `Decline ${names[1]}` }));
  expect(respond).toHaveBeenCalledWith('request-1', false);
  expect(screen.queryByText(names[1])).toBeNull();
  expect(screen.getByText(names[0])).toBeTruthy();
});
it('locks both rows during Accept and preserves the failure message without dropping the request', async () => {
  let reject!: (reason: Error) => void;
  respond.mockImplementation(() => new Promise<void>((_resolve, fail) => { reject = fail; }));
  await render(<FriendRequestsCard />);
  await waitFor(() => expect(screen.getByText(names[0])).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: `Accept ${names[0]}` }));
  expect(respond).toHaveBeenCalledWith('request-0', true);
  expect(screen.getByRole('button', { name: `Decline ${names[1]}` })).toBeDisabled();
  await act(async () => reject(new Error('Synthetic response unavailable')));
  expect(screen.getByRole('alert')).toHaveTextContent('Synthetic response unavailable');
  expect(screen.getByText(names[0])).toBeTruthy();
  expect(screen.getByRole('button', { name: `Accept ${names[0]}` })).toBeEnabled();
});
