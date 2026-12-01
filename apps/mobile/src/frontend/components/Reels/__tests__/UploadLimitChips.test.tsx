/**
 * UX-38 verifies bounded pale faces without changing enforced or spoken facts; static contrast is not every-palette/device proof.
 * UPLOAD-STUDIO-01 upfront limits: the chips read the same constants the picker and Storage guard enforce, and a
 * clip that is already over the cap is refused at pick time only when nothing on the device will compress it.
 */
import { StyleSheet, TurboModuleRegistry } from 'react-native';
import { within } from '@testing-library/react-native';
import { FOCAL } from '@/theme/motion';
import { render, screen } from '@testing-library/react-native';

import { UploadLimitChips, uploadLimits } from '@/components/Reels/UploadLimitChips';
import { PHOTO_STORY_MAX_PHOTOS } from '@/data/highlights';
import { HIGHLIGHT_MAX_BYTES, HIGHLIGHT_MAX_MB, HIGHLIGHT_MAX_SECONDS } from '@/data/media';
import { isHighlightTooBigAsPicked } from '@/services/MediaUploadService';

jest.mock('@expo/vector-icons/Ionicons', () => 'Ionicons');

afterEach(() => { jest.restoreAllMocks(); });

it('derives the video and photo limits from the enforced constants', () => {
  expect(HIGHLIGHT_MAX_MB).toBe(8);
  expect(uploadLimits('video').map((chip) => chip.text)).toEqual([`Up to ${HIGHLIGHT_MAX_SECONDS}s`, `Under ${HIGHLIGHT_MAX_MB} MB`, 'Vertical looks best']);
  expect(uploadLimits('photo_story')[0].text).toBe(`Up to ${PHOTO_STORY_MAX_PHOTOS} photos`);
});

it('reads all limits as one spoken summary', async () => {
  await render(<UploadLimitChips kind="video" />);
  expect(screen.getByLabelText('Limits: up to 45 seconds, under 8 megabytes, vertical video looks best.')).toBeTruthy();
});

it.each(['video','photo_story'] as const)('keeps %s literal facts on three readable bounded chip faces',async(kind)=>{
  await render(<UploadLimitChips kind={kind}/>);
  const faces=[FOCAL.mistJade,FOCAL.mistSlate,FOCAL.mistCyan];
  const luminance=(hex:string)=>{const rgb=[1,3,5].map(i=>{const n=parseInt(hex.slice(i,i+2),16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
  uploadLimits(kind).forEach((fact,index)=>{
    const chip=screen.getByTestId(`upload-limit-chip-${index}`),paint=StyleSheet.flatten(chip.props.style);
    const label=within(chip).getByText(fact.text),ink=StyleSheet.flatten(label.props.style);
    expect(paint).toMatchObject({backgroundColor:faces[index],maxWidth:'100%',flexShrink:1});
    expect(ink).toMatchObject({color:FOCAL.ink,flexShrink:1});expect(label.props.numberOfLines).toBeUndefined();
    const values=[luminance(ink.color),luminance(paint.backgroundColor)].sort((a,b)=>a-b);
    expect((values[1]+.05)/(values[0]+.05)).toBeGreaterThanOrEqual(4.5);
  });
  expect(screen.getByLabelText(`Limits: ${uploadLimits(kind).map(c=>c.spoken).join(', ')}.`)).toBeTruthy();
});

it('refuses an oversized clip at pick time only when it will upload uncompressed', () => {
  const over = HIGHLIGHT_MAX_BYTES + 1;
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  expect(isHighlightTooBigAsPicked(over)).toBe(true);
  expect(isHighlightTooBigAsPicked(HIGHLIGHT_MAX_BYTES)).toBe(false);
  expect(isHighlightTooBigAsPicked(undefined)).toBe(false);
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({} as never);
  expect(isHighlightTooBigAsPicked(over)).toBe(false);
});
