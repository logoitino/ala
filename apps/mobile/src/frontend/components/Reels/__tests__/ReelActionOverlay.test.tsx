/** UX-35 checks selected-halo geometry and measured burst placement while preserving reaction actions.
 * Compact clip identity keeps the real reaction rail; UX-41 places permitted detail copy in one bounded sheet. */
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ReelActionOverlay } from '@/components/Reels/ReelActionOverlay';

jest.mock('@/lib/haptics', () => ({ impactPress: jest.fn() }));
// Details are a real modal; these fixed frame values keep this overlay suite independent of an app provider.
jest.mock('@/hooks/useSheetFrame', () => ({ useSheetFrame: () => ({ dock: { paddingBottom: 12 }, card: { padding: 12 } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/Effects/HypeBurst', () => {
  const { Text } = jest.requireActual('react-native');
  return { HypeBurst: ({ kind }: { kind: string }) => <Text>{`burst:${kind}`}</Text> };
});
const mockRail = { railOrder: ['seki','aura','flex'], showSchool: false, showCaption: false, namePlacement: 'bottom', railSide: 'right' };
beforeEach(() => { mockRail.railSide='right'; mockRail.railOrder=['seki','aura','flex']; });
jest.mock('@/context/AppRuntimeContext', () => ({
  useAppRuntime: () => ({
    live: {
      buttons: { seki: true, aura: true, flex: true, malo: false, more: false },
      highlights: mockRail,
      theme: { jade: '#00E676', background: '#0B1014' },
    },
  }),
}));

const hype = { seki_count: 4, aura_count: 7, flex_count: 2, total_tips_cents: 0 };

function renderRail(voted = { seki: false, aura: false, flex: false }, onReact = jest.fn()) {
  return render(
    <ReelActionOverlay
      athleteName="Sione"
      auraColor="#00E676"
      auraLabel="Rising"
      hype={hype}
      voted={voted}
      onReact={onReact}
    />,
  );
}

describe('ReelActionOverlay hype chips', () => {
  it('only Aura fires the burst; Seki shows the football; Flex has no effect', async () => {
    const onReact = jest.fn();
    await renderRail(undefined, onReact);
    expect(screen.getByText('🏈', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Flex 2'));
    await fireEvent.press(screen.getByLabelText('Seki 4'));
    expect(screen.queryByText(/burst:/)).toBeNull();
    expect(screen.queryByText('SEKI!')).toBeNull();
    expect(screen.queryByText('FLEX!')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Aura 7'));
    expect(screen.queryByText('Seki play')).toBeNull();
    expect(screen.getByText('burst:aura')).toBeTruthy();
    expect(onReact.mock.calls.map(([kind]) => kind)).toEqual(['flex', 'seki', 'aura']);
  });

  it('removing a vote is a plain tap with no burst', async () => {
    const onReact = jest.fn();
    await renderRail({ seki: true, aura: true, flex: false }, onReact);
    await fireEvent.press(screen.getByLabelText('Remove Aura'));
    await fireEvent.press(screen.getByLabelText('Remove Seki'));
    expect(screen.queryByText(/burst:/)).toBeNull();
    expect(onReact.mock.calls.map(([kind]) => kind)).toEqual(['aura', 'seki']);
    expect(screen.getByTestId('hype-halo-aura')).toBeTruthy();
    expect(screen.getByTestId('hype-halo-seki')).toBeTruthy();
    expect(screen.queryByTestId('hype-halo-flex')).toBeNull();
    expect(screen.queryByText('You called it')).toBeNull();
  });

  it('keeps selected Seki and Flex on the working rail without repeating their story below the name', async () => {
    const onReact = jest.fn();
    await renderRail({ seki: true, aura: false, flex: true }, onReact);
    expect(screen.queryByText('You called it')).toBeNull();
    expect(screen.queryByText('Riding with Sione')).toBeNull();
    expect(screen.queryByLabelText('Hide the story')).toBeNull();
    expect(screen.queryByLabelText('Show the Seki and Flex story')).toBeNull();
    expect(screen.getByTestId('hype-halo-seki')).toBeTruthy();
    expect(screen.getByTestId('hype-halo-flex')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Remove Seki'));
    await fireEvent.press(screen.getByLabelText('Remove Flex'));
    expect(onReact.mock.calls.map(([kind]) => kind)).toEqual(['seki', 'flex']);
  });

  it('keeps the current photo description in details instead of enlarging the overlay (UX-41)', async () => {
    await render(<ReelActionOverlay athleteName="Sione" caption="Service day" storyNote="Packing food boxes" auraColor="#00E676" auraLabel="Rising" hype={hype} />);
    expect(screen.queryByText('Packing food boxes')).toBeNull();
    await fireEvent.press(screen.getByLabelText('More about this Highlight'));
    expect(screen.getByText('Packing food boxes')).toBeTruthy();
  });

  it('moves existing uploader recognition behind details and never presents it as the account identity', async () => {
    const recognition=jest.fn();
    await render(<ReelActionOverlay athleteName="Sione" filmedBy="hawksmom" onOpenFilmer={recognition} auraColor="#00E676" auraLabel="Rising" hype={hype} />);
    expect(screen.queryByText(/Filmed by/)).toBeNull();expect(screen.getByText('Account unavailable')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('More about this Highlight'));await fireEvent.press(screen.getByLabelText('View uploader recognition'));expect(recognition).toHaveBeenCalledTimes(1);
  });
  it('places confirmed roster context in details and opens only the confirmed athlete', async () => {
    const onOpenAthlete = jest.fn();
    const view = await render(<ReelActionOverlay athleteName="Sione Tui" tagState="approved" jerseyNumber={0} position="Point guard" auraColor="#00E676" auraLabel="Rising" hype={hype} canOpenAthlete onOpenAthlete={onOpenAthlete} />);
    await fireEvent.press(screen.getByLabelText('Featuring Sione Tui. Open athlete'));
    expect(onOpenAthlete).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText('More about this Highlight'));expect(screen.getByText('#0 · Point guard · Rising')).toBeTruthy();
    await view.rerender(<ReelActionOverlay athleteName="Sione Tui" auraColor="#00E676" auraLabel="Rising" hype={hype} />);
    expect(screen.queryByText(/Point guard/)).toBeNull();expect(screen.queryByText('Featuring Sione Tui')).toBeNull();
  });
});

describe('selected glow clearance (UX-35)',()=>{
 it.each(['seki','aura','flex'] as const)('keeps the %s halo nominal selection envelope inside the bounded rail',async kind=>{
  await renderRail({seki:true,aura:true,flex:true});
  const halo=screen.getByTestId(`hype-halo-${kind}`);
  const rings=halo.children.filter((child):child is Exclude<typeof child,string>=>typeof child!=='string');
  const diameter=Math.max(...rings.map(r=>StyleSheet.flatten(r.props.style).width));
  expect(diameter).toBe(58);
  const viewport=StyleSheet.flatten(screen.getByTestId('reaction-rail-scroll').props.style);
  expect(viewport.minWidth).toBeGreaterThanOrEqual(diameter*1.08);
  expect(viewport.maxWidth).toBe('42%');
  const content=StyleSheet.flatten(screen.getByTestId('reaction-rail-scroll').props.contentContainerStyle);
  expect(content.paddingHorizontal).toBe(8);expect(content.paddingVertical).toBe(12);
  // Explicit selection scale and top/bottom spacing, not a hard upper bound on physical spring overshoot.
  const slot=StyleSheet.flatten(halo.props.style);expect(slot).toMatchObject({width:48,height:48,marginLeft:-24,marginTop:-24});
  const headroom=(diameter*1.08-48)/2;expect(content.paddingVertical).toBeGreaterThan(headroom);
 });
 it.each([20,240])('preserves the measured Aura burst anchor at rail x=%s including content padding and scroll',async x=>{
  await renderRail();const rail=screen.getByTestId('reaction-rail-scroll');
  await fireEvent(rail,'layout',{nativeEvent:{layout:{x,y:100,width:72,height:300}}});
  await fireEvent(rail,'scroll',{nativeEvent:{contentOffset:{x:0,y:30}}});
  await fireEvent(screen.getByTestId('reaction-chip-aura'),'layout',{nativeEvent:{layout:{x:8,y:90,width:56,height:66}}});
  await fireEvent.press(screen.getByLabelText('Aura 7'));
  expect(StyleSheet.flatten(screen.getByText('burst:aura').parent!.props.style)).toMatchObject({left:x+36-110,top:100+90-30+24-110});
 });
 it.each(['left','right'])('retains configured %s rail order and full count labels with glow clearance',async side=>{
  mockRail.railSide=side;mockRail.railOrder=['flex','aura','seki'];
  await render(<ReelActionOverlay athleteName="Sione" auraColor="#00E676" auraLabel="Rising" hype={{...hype,seki_count:1234567}} voted={{seki:false,aura:true,flex:false}} onReact={jest.fn()}/>);
  expect(screen.getByLabelText('Seki 1234567')).toBeTruthy();expect(screen.getByText('1.2M')).toBeTruthy();
  const rail=screen.getByTestId('reaction-rail-scroll');expect(StyleSheet.flatten(rail.props.style)).toMatchObject({minWidth:72,maxWidth:'42%'});
  expect(screen.getByTestId('reaction-chip-flex')).toBeTruthy();expect(screen.getByTestId('hype-halo-aura')).toBeTruthy();
 });
 it('keeps all three unavailable actions disabled without changing selected halos or counts',async()=>{
  const react=jest.fn();await render(<ReelActionOverlay athleteName="Sione" auraColor="#00E676" auraLabel="Rising" hype={hype} voted={{seki:true,aura:true,flex:true}} reacting onReact={react}/>);
  for(const kind of['Seki','Aura','Flex']){const button=screen.getByLabelText(`Remove ${kind}`);expect(button.props.accessibilityState.disabled).toBe(true);await fireEvent.press(button);}
  expect(react).not.toHaveBeenCalled();expect(screen.queryByText('burst:aura')).toBeNull();
 });
});

describe('tag state chip (PRIV-01)', () => {
  const hype = { seki_count: 0, aura_count: 0, flex_count: 0, total_tips_cents: 0 };
  it('shows only confirmed athlete context and no public tag workflow state (UX-41)', async () => {
    const view = await render(<ReelActionOverlay athleteName="Sione" tagState="approved" auraColor="#00E676" auraLabel="Rising" hype={hype} />);
    expect(screen.getByText('Featuring Sione')).toBeTruthy();
    expect(screen.queryByText(/Tagged|Tag pending|Not tagged/)).toBeNull();
    await view.rerender(<ReelActionOverlay athleteName="Sione" tagState="pending" auraColor="#00E676" auraLabel="Rising" hype={hype} />);
    expect(screen.queryByText('Featuring Sione')).toBeNull();
    expect(screen.queryByText(/Tag pending|approve/)).toBeNull();
  });
});
