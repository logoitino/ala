/** UX-43: a late filmer result for a previous profile is never returned under the current profile. */
import { act, renderHook } from '@testing-library/react-native';
import { useFilmerStats } from '../useFilmerStats';
const mockFetch=jest.fn();
jest.mock('@/lib/filmers',()=>({fetchFilmerStats:(...args:unknown[])=>mockFetch(...args)}));
it('drops account A Props that resolve after switching to account B',async()=>{
 const pending:Record<string,(v:unknown)=>void>={};mockFetch.mockImplementation((id:string)=>new Promise(done=>{pending[id]=done;}));
 const view=await renderHook(({id}:{id:string})=>useFilmerStats(id),{initialProps:{id:'A'}});
 await view.rerender({id:'B'});
 await act(async()=>pending.A({clips:1,views:1,hype:1,props:99,auraEarned:0}));expect(view.result.current.stats).toBeNull();
 await act(async()=>pending.B({clips:0,views:0,hype:0,props:3,auraEarned:0}));expect(view.result.current.stats?.props).toBe(3);
});
it('a new guard for the same profile hides the previous result, and a retained old refresh cannot cancel the current read',async()=>{
 const pending:Array<(v:unknown)=>void>=[];mockFetch.mockReset().mockImplementation(()=>new Promise(done=>{pending.push(done);}));
 let g1Alive=true;const g1=()=>g1Alive,g2=()=>true;
 const view=await renderHook(({guard}:{guard:()=>boolean})=>useFilmerStats('A',guard),{initialProps:{guard:g1}});
 await act(async()=>pending[0]({clips:0,views:0,hype:0,props:7,auraEarned:0}));expect(view.result.current.stats?.props).toBe(7);
 const oldRefresh=view.result.current.refresh;
 g1Alive=false;await view.rerender({guard:g2});expect(view.result.current.stats).toBeNull();
 await act(async()=>{await Promise.race([oldRefresh(),Promise.resolve()]);});
 expect(mockFetch).toHaveBeenCalledTimes(2);
 await act(async()=>pending[1]({clips:0,views:0,hype:0,props:8,auraEarned:0}));expect(view.result.current.stats?.props).toBe(8);
});
it('a retained refresh after unmount does not dispatch',async()=>{
 mockFetch.mockReset().mockResolvedValue({clips:0,views:0,hype:0,props:1,auraEarned:0});
 const view=await renderHook(()=>useFilmerStats('A'));await act(async()=>{});const refresh=view.result.current.refresh;const calls=mockFetch.mock.calls.length;
 await view.unmount();await act(async()=>{await refresh();});expect(mockFetch.mock.calls.length).toBe(calls);
});
