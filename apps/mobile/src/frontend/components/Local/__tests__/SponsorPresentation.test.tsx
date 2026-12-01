/** UX-32 verifies tier presentation on synthetic data without starting checkout, changing prices or writing a sponsor. */
import { useRef } from 'react';
import * as Motion from 'react-native-reanimated';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SponsorshipModal } from '../SponsorshipModal';
import { SponsorRailCard } from '../SponsorRailCard';
import { colors } from '@/constants/theme';
import { SPONSOR_TIERS } from '@/data/sponsorships';
const mockPay=jest.fn(),mockWall=jest.fn();
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('@/hooks/useReduceMotion',()=>({useReduceMotion:()=>true}));
jest.mock('@/hooks/useSheetFrame',()=>({useSheetFrame:()=>({dock:{},card:{}})}));
jest.mock('@/context/AppRuntimeContext',()=>({useAppRuntime:()=>({live:{catalog:{sponsorTiers:[]}}})}));
jest.mock('@/context/SoftWallContext',()=>({useSoftWall:()=>({requireAuth:mockWall})}));
jest.mock('@/hooks/useTipCheckout',()=>({useTipCheckout:()=>({startCheckout:mockPay,busy:false})}));
jest.mock('@/components/Effects/CardShine',()=>({CardShine:()=>null}));
jest.mock('expo-blur',()=>({BlurView:require('react-native').View}));
jest.mock('@/lib/haptics',()=>({impactPress:jest.fn()}));
jest.mock('expo-haptics',()=>({impactAsync:jest.fn(async()=>undefined),ImpactFeedbackStyle:{Light:'light'}}));
function contrast(a:string,b:string){const lum=(h:string)=>{const v=[1,3,5].map(i=>{const n=parseInt(h.slice(i,i+2),16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});return v[0]*.2126+v[1]*.7152+v[2]*.0722;};const v=[lum(a),lum(b)].sort((x,y)=>x-y);return(v[1]+.05)/(v[0]+.05);}
function composite(hex:string,base:string){if(hex.length!==9)return hex;const alpha=parseInt(hex.slice(7),16)/255;return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*alpha+parseInt(base.slice(i,i+2),16)*(1-alpha)).toString(16).padStart(2,'0')).join('');}
function painted(node:any){while(node){const style=StyleSheet.flatten(node.props.style);if(style?.backgroundColor)return style;node=node.parent;}throw new Error('Missing painted card');}
beforeEach(()=>{jest.clearAllMocks();jest.spyOn(Motion,'useSharedValue').mockImplementation(((initial:number)=>useRef({value:initial}).current)as typeof Motion.useSharedValue);});
afterEach(()=>jest.restoreAllMocks());
it('keeps Silver text readable in selected and unselected cards while prices, tiers and actions remain unchanged',async()=>{
 await render(<SponsorshipModal visible onClose={jest.fn()} onSponsored={jest.fn(async()=>undefined)}/>);
 const silver=SPONSOR_TIERS[0];
 const verify=()=>{const button=screen.getByLabelText(`${silver.name}, $${silver.dollars}`);const label=within(button).getByText(silver.name);const surface=painted(label);const bg=composite(surface.backgroundColor,colors.surface);
 for(const text of [silver.name,silver.badge,`$${silver.dollars}`]){const ink=StyleSheet.flatten(within(button).getByText(text).props.style).color;expect(ink).toBe(colors.text);expect(contrast(ink,bg)).toBeGreaterThanOrEqual(4.5);}
 expect(within(button).getByText(silver.perks)).toBeTruthy();return button;};
 expect(verify().props.accessibilityState.selected).toBe(true);
 await fireEvent.press(screen.getByLabelText(`${SPONSOR_TIERS[1].name}, $${SPONSOR_TIERS[1].dollars}`));
 expect(verify().props.accessibilityState.selected).toBe(false);expect(mockPay).not.toHaveBeenCalled();expect(mockWall).not.toHaveBeenCalled();
});
it.each(SPONSOR_TIERS)('preserves the %s sponsor rail identity and readable opaque tier badge',async tier=>{
 const press=jest.fn(),layout=jest.fn();
 await render(<SponsorRailCard sponsor={{id:'fixture',business_name:'Fixture community business with a long name',school_team:'Fixture school team',logo_url:'',tier:tier.id,amount_cents:tier.dollars*100,aura_points:tier.auraPoints}} highlighted={false} onLayoutX={layout} onPress={press}/>);
 const badge=screen.getByText(tier.badge);const surface=painted(badge);expect(surface.backgroundColor).toBe(colors.surface);expect(contrast(StyleSheet.flatten(badge.props.style).color,surface.backgroundColor)).toBeGreaterThanOrEqual(4.5);
 expect(screen.getByText('Fixture community business with a long name').props.numberOfLines).toBeUndefined();
 await fireEvent.press(screen.getByRole('button'));expect(press).toHaveBeenCalledTimes(1);expect(mockPay).not.toHaveBeenCalled();
});
