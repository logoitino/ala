/** UX-32 checks real card paint and preserves Highlight play/gift/cheer callback boundaries with synthetic data only. */
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { DesktopHighlightCard } from '../DesktopHighlightCard';
import type { HighlightClip } from '@/data/highlights';
import { FOCAL } from '@/theme/motion';
const mockWall=jest.fn();
let mockCheered=false;
jest.mock('@/context/AuthContext',()=>({useAuth:()=>({user:null})}));
jest.mock('@/context/SoftWallContext',()=>({useSoftWall:()=>({requireAuth:mockWall})}));
jest.mock('@/lib/reelVotes',()=>({loadReelVotes:async()=>({seki:mockCheered}),markReelVote:jest.fn(),clearReelVote:jest.fn()}));
jest.mock('@/services/OfflineQueue',()=>({offlineQueue:{captureActor:()=>null}}));
jest.mock('@/services/TelemetryManager',()=>({telemetry:{trackFeature:jest.fn()}}));
const clip={id:'test-card',athleteName:'Fixture Athlete',school:'Fixture School',sport:'Basketball',tag:'Fixture highlight',videoUrl:'https://example.com/fixture.mp4',sekiCount:7} as HighlightClip;
function contrast(a:string,b:string){const lum=(h:string)=>{const v=[1,3,5].map(i=>{const n=parseInt(h.slice(i,i+2),16)/255;return n<=0.04045?n/12.92:((n+.055)/1.055)**2.4;});return v[0]*.2126+v[1]*.7152+v[2]*.0722;};const v=[lum(a),lum(b)].sort((x,y)=>x-y);return(v[1]+.05)/(v[0]+.05);}
beforeEach(()=>{jest.clearAllMocks();mockCheered=false;});
it('keeps unselected Cheer text/count readable on its actual painted surface without performing a vote',async()=>{
 await render(<DesktopHighlightCard clip={clip} player={null} onPlay={jest.fn()} onTip={jest.fn()}/>);
 const button=screen.getByRole('button',{name:'Cheer · Seki 7'});const surface=StyleSheet.flatten(button.props.style);
 expect(surface.backgroundColor).toBe(FOCAL.mistJade);
 for(const text of ['Cheer','7'])expect(contrast(StyleSheet.flatten(within(button).getByText(text).props.style).color,surface.backgroundColor)).toBeGreaterThanOrEqual(4.5);
 expect(button.props.accessibilityState.selected).toBe(false);
 await fireEvent.press(button);expect(mockWall).toHaveBeenCalledWith(expect.objectContaining({kind:'signin',resume:expect.any(Function)}));
});
it('keeps the recorded selected heart/label and contrast without invoking a vote',async()=>{
 mockCheered=true;await render(<DesktopHighlightCard clip={clip} player={null} onPlay={jest.fn()} onTip={jest.fn()}/>);
 const button=await screen.findByRole('button',{name:'Cheered · Seki 7'});expect(button.props.accessibilityState.selected).toBe(true);
 const surface=StyleSheet.flatten(button.props.style);for(const text of ['Cheer','7'])expect(contrast(StyleSheet.flatten(within(button).getByText(text).props.style).color,surface.backgroundColor)).toBeGreaterThanOrEqual(4.5);
 expect(mockWall).not.toHaveBeenCalled();
});
it.each(['video','photo_story'] as const)('retains %s opening and gift callbacks instead of adding side effects to presentation',async mediaType=>{
 const play=jest.fn(),gift=jest.fn();await render(<DesktopHighlightCard clip={{...clip,mediaType}} player={null} onPlay={play} onTip={gift}/>);
 await fireEvent.press(screen.getByRole('button',{name:mediaType==='photo_story'?'Open photo story: Fixture highlight':'Play Highlight: Fixture highlight'}));expect(play).toHaveBeenCalledTimes(1);
 await fireEvent.press(screen.getByRole('button',{name:'Send a gift'}));expect(gift).toHaveBeenCalledTimes(1);
});
