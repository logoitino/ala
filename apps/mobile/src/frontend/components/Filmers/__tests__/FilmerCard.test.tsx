/** UX-43 Filmer invitation appears only before the owner's first post; earned credit still renders. */
import { render, screen } from '@testing-library/react-native';
import { FilmerCard } from '../FilmerCard';
const zero={clips:0,views:0,hype:0,props:0,auraEarned:0};
it('shows the first-clip invitation only to an owner who has not posted',async()=>{
 const view=await render(<FilmerCard stats={zero} own onFilm={jest.fn()}/>);expect(screen.getByText('Film a teammate’s play')).toBeTruthy();
 await view.rerender(<FilmerCard stats={zero} own hasPosts onFilm={jest.fn()}/>);expect(screen.queryByText('Film a teammate’s play')).toBeNull();
 await view.rerender(<FilmerCard stats={zero}/>);expect(screen.queryByText('Film a teammate’s play')).toBeNull();
});
it('keeps confirmed filmer credit visible after posting',async()=>{
 await render(<FilmerCard stats={{clips:3,views:40,hype:5,props:2,auraEarned:10}} own hasPosts/>);expect(screen.getByText('Props')).toBeTruthy();
});
