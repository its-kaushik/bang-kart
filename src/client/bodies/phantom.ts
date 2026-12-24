import { CylinderGeometry, TorusGeometry } from 'three';
import { box, plate } from '../drivers/sculpt';
import { design, panel, sides, tyre } from './model';
import { QUARTER } from './parts';

const violet = 0x8133c8, lilac = 0xb155ff, plum = 0x462273, cyan = 0x00edff;

export const phantom = design(({shell: b, base}) => {
  b.add(panel([-1,-.55,.55,.3,.7,.09], [0,-.46,.46,.26,.55,.09], [1.1,-.2,.2,.24,.39,.05]),0x302345);
  b.add(panel([.29,-.35,.35,.38,.73,.06],[1.1,-.22,.22,.26,.405,.055]),plum);
  b.add(box(.45,.14,.14,.038),violet,0,.34,1.095);
  b.add(box(.94,.14,.24,.05),violet,0,.74,-.815);
  for (const s of sides) {
    // Swept fins and narrow nose blades framing the dark cockpit.
    const wing = (...rows: Parameters<typeof panel>) => panel(...rows.map(([z,l,r,b,t,c]) =>
      [z,s > 0 ? l : -r,s > 0 ? r : -l,b,t,c] as const));
    b.add(wing([-.68,.33,.54,.49,.84,.055],[-.12,.32,.8,.39,.81,.1],
      [.55,.28,.68,.35,.659,.07],[1.105,.13,.28,.265,.422,.04]),violet);
    b.add(wing([-.99,.43,.83,.47,.61,.04],[-.72,.4,.91,.42,.745,.085],[-.13,.33,.57,.4,.64,.055]),plum);
    b.add(box(.31,.155,.54,.052),lilac,s*.476,.827,-.698,0,.18);
    b.add(plate([[-.037,-.19],[.052,.081],[.009,.19],[-.04,.067]],.018,0),cyan,s*.225,.576,.729,s*.32,-1.13);
    b.add(new CylinderGeometry(.219,.219,.24,24).rotateX(QUARTER),tyre,s*.29,.52,-.993);
    b.add(new TorusGeometry(.145,.039,8,24),cyan,s*.29,.52,-1.122);
    b.add(new TorusGeometry(.145,.013,6,24),0xd9ffff,s*.29,.52,-1.151);
    for (const z of [-.68,.68]) {
      const x = s*.592;
      base.add(new CylinderGeometry(.305,.245,.09,24),tyre,x,.14,z);
      base.add(new CylinderGeometry(.315,.315,.072,24),cyan,x,.212,z);
      base.add(new CylinderGeometry(.318,.318,.023,24),0xc7ffff,x,.216,z);
      base.add(new CylinderGeometry(.25,.32,.085,24),0x39324c,x,.289,z);
      base.add(new CylinderGeometry(.135,.195,.094,16),plum,x,.375,z);
    }
  }
});
