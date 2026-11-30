import test from 'node:test';
import assert from 'node:assert/strict';
import { EmergencySystem } from '../js/system.js';

function setup() {
  let time = 1000;
  const system = new EmergencySystem({ persist: false, clock: () => time });
  return { system, tick: (ms = 1000) => { time += ms; } };
}
const doctor = (s, name = 'Doutor') => s.addDoctor({ name, license: `CRM-FICT-${s.nextDoctorId}` });

test('Cadastro cria IDs automáticos e valida nome/risco', () => {
  const {system:s}=setup();
  assert.equal(s.addPatient({name:' Ana ',risk:1}).id,1);
  assert.throws(()=>s.addPatient({name:'',risk:1}),/nome/);
  assert.throws(()=>s.addPatient({name:'Bia',risk:6}),/risco/);
  assert.equal(s.addPatient({name:'Bia',risk:2}).id,2);
});

test('Paciente prioritário é chamado antes do mais antigo', () => {
  const {system:s,tick}=setup(); doctor(s);
  s.addPatient({name:'Chegou primeiro',risk:5}); tick(); s.addPatient({name:'Emergência',risk:1});
  assert.equal(s.callNext().patientName,'Emergência');
});

test('Empate de risco respeita horário de chegada e depois menor ID', () => {
  const {system:s}=setup(); doctor(s);
  s.addPatient({name:'Primeiro',risk:2}); s.addPatient({name:'Segundo',risk:2});
  assert.equal(s.callNext().patientName,'Primeiro');
});

test('Sem médico disponível, paciente continua aguardando', () => {
  const {system:s}=setup(); s.addPatient({name:'Paciente',risk:1});
  assert.throws(()=>s.callNext(),/continua na fila/);
  assert.equal(s.getWaitingPatients().length,1);
});

test('Médico ocupado não recebe dois atendimentos simultâneos', () => {
  const {system:s}=setup(); doctor(s); s.addPatient({name:'A',risk:1}); s.addPatient({name:'B',risk:2});
  s.callNext(); assert.throws(()=>s.callNext(),/continua na fila/);
  assert.equal(s.getActiveConsultations().length,1);
});

test('Dois médicos permitem atendimentos simultâneos em profissionais diferentes', () => {
  const {system:s}=setup(); doctor(s,'A'); doctor(s,'B');
  s.addPatient({name:'P1',risk:1}); s.addPatient({name:'P2',risk:2});
  const a=s.callNext(), b=s.callNext();
  assert.notEqual(a.doctorId,b.doctorId); assert.equal(s.getActiveConsultations().length,2);
});

test('Conclusão incrementa contador; cancelamento não incrementa', () => {
  const {system:s}=setup(); const d=doctor(s); s.addPatient({name:'A',risk:1}); s.addPatient({name:'B',risk:2});
  const a=s.callNext(); s.confirmRoomEntry(a.id); s.finishConsultation(a.id,'CONCLUÍDO');
  const b=s.callNext(); s.finishConsultation(b.id,'CANCELADO');
  assert.equal(s.doctors.get(d.id).completedCount,1);
});

test('Reclassificação muda prioridade sem duplicar registro', () => {
  const {system:s}=setup(); doctor(s);
  const a=s.addPatient({name:'A',risk:5}); s.addPatient({name:'B',risk:3});
  s.reclassifyPatient(a.id,1);
  assert.equal(s.getWaitingPatients()[0].id,a.id); assert.equal(s.getPatientsByArrival().length,2);
});

test('Não permite reclassificar paciente que já foi chamado', () => {
  const {system:s}=setup(); doctor(s); const p=s.addPatient({name:'A',risk:2}); s.callNext();
  assert.throws(()=>s.reclassifyPatient(p.id,1),/aguardando/);
});

test('Não permite alterar disponibilidade durante consulta', () => {
  const {system:s}=setup(); const d=doctor(s); s.addPatient({name:'A',risk:1}); s.callNext();
  assert.throws(()=>s.setDoctorAvailability(d.id,'INDISPONÍVEL'),/durante um atendimento/);
});

test('Médico indisponível não é selecionado e pode voltar a ficar disponível', () => {
  const {system:s}=setup(); const d1=doctor(s,'A'); const d2=doctor(s,'B');
  s.setDoctorAvailability(d1.id,'INDISPONÍVEL'); s.addPatient({name:'A',risk:1});
  assert.equal(s.callNext().doctorId,d2.id);
  s.setDoctorAvailability(d1.id,'DISPONÍVEL'); assert.equal(s.doctors.get(d1.id).operationalStatus,'DISPONÍVEL');
});

test('Distribuição seleciona médico com menor número de consultas concluídas', () => {
  const {system:s,tick}=setup(); const a=doctor(s,'A'); const b=doctor(s,'B');
  s.addPatient({name:'P1',risk:1}); const c=s.callNext(); s.confirmRoomEntry(c.id); s.finishConsultation(c.id,'CONCLUÍDO');
  tick(); s.addPatient({name:'P2',risk:1});
  assert.equal(s.callNext().doctorId,b.id);
  assert.equal(s.doctors.get(a.id).completedCount,1);
});

test('Empate de carga escolhe médico há mais tempo sem receber paciente', () => {
  const {system:s,tick}=setup(); const a=doctor(s,'A'); tick(5000); const b=doctor(s,'B');
  s.addPatient({name:'P1',risk:1}); assert.equal(s.callNext().doctorId,a.id);
  const c=s.getActiveConsultations()[0]; s.finishConsultation(c.id,'CANCELADO');
  s.addPatient({name:'P2',risk:1}); assert.equal(s.callNext().doctorId,b.id);
});

test('Rejeita registro profissional duplicado ignorando maiúsculas/minúsculas', () => {
  const {system:s}=setup(); s.addDoctor({name:'A',license:'CRM-FICT-1'});
  assert.throws(()=>s.addDoctor({name:'B',license:'crm-fict-1'}),/já está cadastrado/);
});

test('Busca por ID e relatórios por médico retornam dados corretos', () => {
  const {system:s}=setup(); const d=doctor(s); const p=s.addPatient({name:'Paciente',risk:1});
  const c=s.callNext(); s.confirmRoomEntry(c.id); s.finishConsultation(c.id,'CONCLUÍDO');
  assert.equal(s.getPatient(p.id).name,'Paciente');
  assert.equal(s.getConsultationsByPatientId(p.id).length,1);
  assert.equal(s.getConsultationsByDoctorId(d.id).length,1);
  assert.equal(s.getDoctorStats()[0].completed,1);
});

test('Resumo separa estados de pacientes e médicos', () => {
  const {system:s}=setup(); doctor(s); s.addPatient({name:'A',risk:1}); s.addPatient({name:'B',risk:2});
  s.cancelWaitingPatient(2); const summary=s.getSummary();
  assert.equal(summary.waiting,1); assert.equal(summary.cancelled,1); assert.equal(summary.doctorsAvailable,1);
});

test('Validador identifica estado consistente antes e depois do fluxo', () => {
  const {system:s}=setup(); doctor(s); s.addPatient({name:'A',risk:1});
  assert.deepEqual(s.validateConsistency(),{valid:true,errors:[]});
  const c=s.callNext(); assert.equal(s.validateConsistency().valid,true);
  s.confirmRoomEntry(c.id); s.finishConsultation(c.id,'CONCLUÍDO'); assert.equal(s.validateConsistency().valid,true);
});

test('Cancelamento de paciente aguardando não o remove do histórico cronológico', () => {
  const {system:s}=setup(); const p=s.addPatient({name:'A',risk:5}); s.cancelWaitingPatient(p.id);
  assert.equal(s.getPatientsByArrival()[0].status,'CANCELADO');
});

test('Três médicos recebem pacientes simultâneos sem duplicar atribuições', () => {
  const {system:s}=setup(); const doctors=[doctor(s,'A'),doctor(s,'B'),doctor(s,'C')];
  for(let i=0;i<3;i++) s.addPatient({name:`Paciente ${i+1}`,risk:i+1});
  const calls=[s.callNext(),s.callNext(),s.callNext()];
  assert.equal(new Set(calls.map(c=>c.doctorId)).size,3);
  assert.deepEqual(new Set(calls.map(c=>c.doctorId)),new Set(doctors.map(d=>d.id)));
  assert.equal(s.validateConsistency().valid,true);
});

test('Múltiplas reclassificações e cancelamento mantêm heap e cadastro consistentes', () => {
  const {system:s}=setup(); doctor(s);
  const p1=s.addPatient({name:'Paciente 1',risk:5});
  const p2=s.addPatient({name:'Paciente 2',risk:4});
  const p3=s.addPatient({name:'Paciente 3',risk:3});
  s.reclassifyPatient(p1.id,2); s.reclassifyPatient(p1.id,1); s.reclassifyPatient(p2.id,5);
  s.cancelWaitingPatient(p3.id);
  assert.deepEqual(s.getWaitingPatients().map(p=>p.id),[p1.id,p2.id]);
  assert.equal(s.getPatientsByArrival().length,3);
  assert.equal(s.validateConsistency().valid,true);
});

test('Carga de muitos pacientes preserva prioridade e unicidade dos IDs', () => {
  const {system:s}=setup(); doctor(s);
  for(let i=0;i<500;i++) s.addPatient({name:`Paciente ${i}`,risk:(i%5)+1});
  assert.equal(s.getPatientsByArrival().length,500);
  assert.equal(s.getWaitingPatients().length,500);
  assert.equal(s.getWaitingPatients()[0].risk,1);
  assert.equal(new Set(s.getWaitingPatients().map(p=>p.id)).size,500);
  assert.equal(s.validateConsistency().valid,true);
});


test('Empate completo entre médicos escolhe o menor ID', () => {
  const {system:s}=setup();
  const first=doctor(s,'Primeiro'); doctor(s,'Segundo');
  s.addPatient({name:'Paciente',risk:1});
  assert.equal(s.callNext().doctorId,first.id);
});

test('Persistência restaura fila, consulta ativa e médico ocupado', () => {
  const store = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key,value) => store.set(key,value),
    removeItem: key => store.delete(key)
  };
  try {
    const first = new EmergencySystem({persist:true,clock:()=>5000});
    const d = first.addDoctor({name:'Doutora Teste',license:'CRM-FICT-PERSIST'});
    first.addPatient({name:'Paciente aguardando',risk:4});
    first.addPatient({name:'Paciente em consulta',risk:1});
    const active = first.callNext();
    const restored = new EmergencySystem({persist:true,clock:()=>9000});
    assert.equal(restored.getWaitingPatients().length,1);
    assert.equal(restored.getActiveConsultations().length,1);
    assert.equal(restored.doctors.get(d.id).operationalStatus,'RESERVADO');
    assert.equal(restored.availableDoctors.size(),0);
    assert.equal(restored.validateConsistency().valid,true,restored.validateConsistency().errors.join('; '));
    restored.confirmRoomEntry(active.id); restored.finishConsultation(active.id,'CONCLUÍDO');
    assert.equal(restored.doctors.get(d.id).completedCount,1);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});


test('Distribuição automática encaminha pacientes pela prioridade sempre que há médicos livres', () => {
  const {system:s}=setup();
  const d1=doctor(s,'Médica A'); const d2=doctor(s,'Médico B');
  s.addPatient({name:'Chegou primeiro, risco 5',risk:5});
  s.addPatient({name:'Emergência, risco 1',risk:1});
  s.addPatient({name:'Muito urgente, risco 2',risk:2});
  const started=s.dispatchAvailable();
  assert.equal(started.length,2);
  assert.equal(started[0].patientName,'Emergência, risco 1');
  assert.equal(started[1].patientName,'Muito urgente, risco 2');
  assert.equal(s.getWaitingPatients().length,1);
  assert.equal(s.getWaitingPatients()[0].name,'Chegou primeiro, risco 5');
  assert.equal(new Set(started.map(c=>c.doctorId)).size,2);
  assert.equal(s.validateConsistency().valid,true);
});

test('Distribuição automática atende o próximo paciente quando um médico é liberado', () => {
  const {system:s}=setup(); doctor(s,'Médica');
  s.addPatient({name:'Paciente 1',risk:3});
  s.addPatient({name:'Paciente 2',risk:1});
  const first=s.dispatchAvailable();
  assert.equal(first.length,1);
  assert.equal(first[0].patientName,'Paciente 2');
  assert.equal(s.getWaitingPatients().length,1);
  s.confirmRoomEntry(first[0].id); s.finishConsultation(first[0].id,'CONCLUÍDO');
  const next=s.dispatchAvailable();
  assert.equal(next.length,1);
  assert.equal(next[0].patientName,'Paciente 1');
  assert.equal(s.getWaitingPatients().length,0);
  assert.equal(s.validateConsistency().valid,true);
});

test('Distribuição automática não remove paciente da fila se não houver médico disponível', () => {
  const {system:s}=setup();
  s.addPatient({name:'Paciente aguardando',risk:1});
  assert.deepEqual(s.dispatchAvailable(),[]);
  assert.equal(s.getWaitingPatients().length,1);
  assert.equal(s.getPatient(1).status,'AGUARDANDO');
});

test('Fluxo UPA: recepção registra sem risco e triagem coloca na fila', () => {
  const {system:s}=setup();
  const p=s.registerAtReception({name:'Paciente Recepção'});
  assert.equal(p.status,'AGUARDANDO_TRIAGEM');
  assert.equal(p.risk,null);
  assert.equal(s.getTriageQueue().length,1);
  s.triagePatient(p.id,2);
  assert.equal(s.getTriageQueue().length,0);
  assert.equal(s.getWaitingPatients()[0].id,p.id);
  assert.equal(s.validateConsistency().valid,true);
});

test('Triagem não permite risco inválido nem classificar duas vezes', () => {
  const {system:s}=setup(); const p=s.registerAtReception({name:'Paciente'});
  assert.throws(()=>s.triagePatient(p.id,7),/risco/);
  s.triagePatient(p.id,3);
  assert.throws(()=>s.triagePatient(p.id,1),/aguardando triagem/);
});

test('Chamada informa consultório e confirma entrada para iniciar cronômetro', () => {
  const {system:s,tick}=setup(); const d=s.addDoctor({name:'Dra. Ana',license:'CRM-FICT-ROOM',room:'Consultório 07'});
  const p=s.addPatient({name:'Paciente',risk:1}); const c=s.callNext();
  assert.equal(c.room,'Consultório 07'); assert.equal(c.callStatus,'CHAMADO'); assert.equal(c.startedAt,null);
  assert.equal(s.getCalledPatients().length,1);
  tick(2500); s.confirmRoomEntry(c.id);
  assert.equal(c.callStatus,'EM_CONSULTORIO'); assert.equal(c.startedAt,3500);
  assert.equal(s.getRoomBoard()[0].consultation.patientId,p.id);
  assert.equal(s.doctors.get(d.id).operationalStatus,'EM_ATENDIMENTO');
  assert.equal(s.validateConsistency().valid,true);
});

test('Desfazer chamada antes da entrada devolve paciente à fila e libera consultório', () => {
  const {system:s}=setup(); const d=doctor(s); const p=s.addPatient({name:'Paciente',risk:1});
  const c=s.callNext(); s.undoCall(c.id);
  assert.equal(s.getPatient(p.id).status,'AGUARDANDO');
  assert.equal(s.doctors.get(d.id).operationalStatus,'DISPONÍVEL');
  assert.equal(s.getWaitingPatients().length,1);
  assert.equal(s.getActiveConsultations().length,0);
  assert.equal(s.validateConsistency().valid,true);
});

test('Lista cronológica suporta chegada fora da ordem de cadastro',()=>{
 const {system:s,tick}=setup();
 s.addPatient({name:'Primeiro cadastro',risk:3}); tick(-500);
 s.addPatient({name:'Chegada anterior',risk:3});
 s.addPatient({name:'Mesmo horário',risk:3});
 assert.deepEqual(s.getPatientsByArrival().map(p=>p.id),[2,3,1]);
});

 test('Chamada reserva médico e impede conclusão antes da entrada',()=>{
 const {system:s,tick}=setup(); const d=doctor(s); const p=s.addPatient({name:'A',risk:1}); s.addPatient({name:'B',risk:2});
 const c=s.callNext(); assert.equal(p.status,'CHAMADO'); assert.equal(d.operationalStatus,'RESERVADO');
 assert.throws(()=>s.callNext(),/continua na fila/); assert.throws(()=>s.finishConsultation(c.id),/Confirme/);
 assert.equal(s.getWaitingPatients().length,1); tick(); s.confirmRoomEntry(c.id); assert.equal(p.status,'EM_ATENDIMENTO'); assert.equal(d.operationalStatus,'EM_ATENDIMENTO');
 s.finishConsultation(c.id); assert.equal(d.operationalStatus,'DISPONÍVEL'); assert.equal(s.getWaitingPatients().length,1); assert.equal(s.validateConsistency().valid,true);
 });
