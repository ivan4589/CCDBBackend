import { programTransitions } from './m02.module';
describe('M02 programa: transiciones iniciales',()=>{
 it('exige revisión antes de aprobación',()=>{expect(programTransitions.BORRADOR).toEqual(['EN_REVISION']);expect(programTransitions.EN_REVISION).toContain('APROBADO');});
 it('no permite reactivar programas cerrados',()=>{expect(programTransitions.FINALIZADO).toEqual([]);expect(programTransitions.CANCELADO).toEqual([]);});
 it('permite suspender y reactivar un programa activo',()=>{expect(programTransitions.ACTIVO).toContain('SUSPENDIDO');expect(programTransitions.SUSPENDIDO).toContain('ACTIVO');});
});
