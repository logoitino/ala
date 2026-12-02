/** UX-43 own Stats totals come only from a confirmed owner read; unknown, loading or failed values stay a dash. */
import { render, screen } from '@testing-library/react-native';
import { OwnActivityStats } from '../OwnActivityStats';
const clip=(id:string,by:string,extra={})=>({id,athleteName:'',school:'',tag:id,videoUrl:'v',uploadedBy:by,sekiCount:1,auraCount:2,flexCount:0,...extra});
it('counts only the owner posts and keeps unknown views honest',async()=>{
 await render(<OwnActivityStats clips={[clip('a','me',{viewCount:4}),clip('b','me'),clip('c','other',{sekiCount:50})]} ownerProfileId="me" confirmed filmer={null} auraPoints={705}/>);
 expect(screen.getByText('2')).toBeTruthy();expect(screen.getByText('6')).toBeTruthy();
 expect(screen.getAllByText('—')).toHaveLength(2);expect(screen.getByText('705')).toBeTruthy();expect(screen.getByText(/currently loaded Highlights, not lifetime/)).toBeTruthy();
});
it('an unconfirmed (loading/failed) read is unknown, never zero, and nonfinite counts are not summed',async()=>{
 const view=await render(<OwnActivityStats clips={[]} ownerProfileId="me" confirmed={false} filmer={{clips:0,views:0,hype:0,props:Number.NaN,auraEarned:0}} auraPoints={null}/>);
 expect(screen.queryByText('0')).toBeNull();expect(screen.getAllByText('—')).toHaveLength(5);
 await view.rerender(<OwnActivityStats clips={[clip('a','me',{sekiCount:Number.NaN})]} ownerProfileId="me" confirmed filmer={null}/>);
 expect(screen.getByText('1')).toBeTruthy();expect(screen.getAllByText('—')).toHaveLength(4);
});
