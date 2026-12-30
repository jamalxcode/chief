// Noura Labib, the second character: what differs from Chief. Her files come from tools/build_face.py and tools/her.py.
import {EXPRESSIONS} from './face.js';

export const HER = {
  name: 'Noura', label: 'Noura, a woman with dark hair tied back', pictures: 'assets/her/', cut: 'assets/her/matte.webp',
  expressions: {
    ...EXPRESSIONS,
    rest:      {up:{soft:.4, listen:.12}, low:{soft:.45, smile:.1}},
    soft:      {up:{soft:.75, smile:.3}, low:{soft:.6, smile:.4}, tilt:1},
    smile:     {up:{smile:1}, low:{smile:1}, tilt:1.5},
    amused:    {up:{amused:1}, low:{amused:1}, tilt:-1.5},
    surprised: {up:{shock:.55, surprised:.45}, low:{shock:.5, surprised:.5}, nod:-5},
    serious:   {up:{serious:.8, focused:.2}, low:{serious:1}},
    sad:         {up:{sad:1}, low:{sad:1}, tilt:-2, nod:3},
    proud:       {up:{proud:1}, low:{proud:1}, nod:-4},
    shy:         {up:{shy:1}, low:{shy:1}, tilt:2.5, nod:4, gx:.3, gy:.4},
    playful:     {up:{playful:1}, low:{playful:1}, tilt:3},
    unimpressed: {up:{unimpressed:1}, low:{unimpressed:1}, tilt:-1},
  },
  push: {}, strong: {ah:'aaa', ee:'eee', oo:'ooo', mbp:'mm'}, neck: [329, 70], crop: 440, eyes: 'listen', lids: ['half', 'almost'], almond: .4,
  // How much more her brows (.5 is Chief's), her head (1 is his), how far it turns (1 is his) and the shine of her teeth (0 is his) do as she talks.
  // `vary`: no two phrases move her alike.
  lively: {brows: 1.6, head: 2.8, widest: 1.5, gleam: .12, vary: true},
  teeth: {ah: 'aaa', gut: 'aaa', eh: 'aaa', kg: 'aaa', r: 'aaa', surprised: 'aaa', shock: 'aaa', eee: 'ee', oo: 'oh', ooo: 'oh'},
  iris: 280,       // her hazel irises are lighter than his brown ones: tools/face_check.mjs counts anything darker than this as iris
};
