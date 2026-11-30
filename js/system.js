import { HashTable, AVLTree, BinaryHeap, comparePatients, compareDoctors } from './structures.js';

const STORAGE_KEY = 'sigae-web-v2';
export class EmergencySystem {
  constructor({ persist = true, clock = () => Date.now() } = {}) {
    this.persist = persist; this.clock = clock;
    this.patients = new HashTable(); this.doctors = new HashTable();
    this.arrivalTree = new AVLTree((a, b) => a.arrivalTime - b.arrivalTime || a.id - b.id);
    this.waitingHeap = new BinaryHeap(comparePatients);
    this.availableDoctors = new BinaryHeap(compareDoctors);
    this.consultations = [];
    this.nextPatientId = 1; this.nextDoctorId = 1; this.nextConsultationId = 1;
    if (persist) this.load();
  }
  now() { return this.clock(); }
  save() {
    if (!this.persist || typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      patients: this.arrivalTree.toArray(), doctors: this.doctors.values(), consultations: this.consultations,
      nextPatientId: this.nextPatientId, nextDoctorId: this.nextDoctorId, nextConsultationId: this.nextConsultationId
    }));
  }
  load() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('sigae-web-v1');
      const data = JSON.parse(raw || 'null'); if (!data) return;
      this.nextPatientId = Number.isInteger(data.nextPatientId) ? data.nextPatientId : 1;
      this.nextDoctorId = Number.isInteger(data.nextDoctorId) ? data.nextDoctorId : 1;
      this.nextConsultationId = Number.isInteger(data.nextConsultationId) ? data.nextConsultationId : 1;
      this.consultations = Array.isArray(data.consultations) ? data.consultations : [];
      for (const p of data.patients || []) {
        if (!p || !Number.isInteger(p.id) || this.patients.has(p.id)) continue;
        this.patients.set(p.id,p); this.arrivalTree.insert(p);
        if (p.status === 'AGUARDANDO' && Number.isInteger(p.risk)) this.waitingHeap.push(p);
      }
      for (const d of data.doctors || []) {
        if (!d || !Number.isInteger(d.id) || this.doctors.has(d.id)) continue;
        if (!d.room) d.room = `Consultório ${String(d.id).padStart(2,'0')}`;
        for (const c of this.consultations.filter(x => x.doctorId === d.id)) { c.room = c.room || d.room; c.callStatus = c.callStatus || 'EM_CONSULTORIO'; c.calledAt = c.calledAt || c.startedAt || this.now(); }
        const active = this.consultations.find(c => c.id === d.activeConsultationId && c.status === 'EM_ATENDIMENTO');
        if (active) { d.operationalStatus = active.callStatus === 'CHAMADO' ? 'RESERVADO' : 'EM_ATENDIMENTO'; const p=this.getPatient(active.patientId); if(p) p.status=active.callStatus==='CHAMADO'?'CHAMADO':'EM_ATENDIMENTO'; }
        else if (d.activeConsultationId || ['RESERVADO','EM_ATENDIMENTO'].includes(d.operationalStatus)) { d.operationalStatus = 'DISPONÍVEL'; d.activeConsultationId = null; }
        this.doctors.set(d.id,d); if (d.operationalStatus === 'DISPONÍVEL') this.availableDoctors.push(d);
      }
    } catch (error) { console.error('Falha ao recuperar dados locais:', error); }
  }
  registerAtReception({ name, notes = '' }) {
    const cleanName = String(name ?? '').trim();
    if (!cleanName) throw new Error('Informe o nome do paciente.');
    const patient = { id:this.nextPatientId++, name:cleanName, risk:null, notes:String(notes ?? '').trim(), arrivalTime:this.now(), triagedAt:null, status:'AGUARDANDO_TRIAGEM' };
    this.patients.set(patient.id,patient); this.arrivalTree.insert(patient); this.save(); return patient;
  }
  triagePatient(id, risk) {
    const patient = this.getPatient(id); const numericRisk = Number(risk);
    if (!patient) throw new Error('Paciente não encontrado.');
    if (patient.status !== 'AGUARDANDO_TRIAGEM') throw new Error('Somente pacientes aguardando triagem podem ser classificados.');
    if (!Number.isInteger(numericRisk) || numericRisk < 1 || numericRisk > 5) throw new Error('O risco deve estar entre 1 e 5.');
    patient.risk = numericRisk; patient.triagedAt = this.now(); patient.status = 'AGUARDANDO';
    this.waitingHeap.push(patient); this.save(); return patient;
  }
  addPatient({ name, risk, notes = '' }) {
    if (risk === undefined || risk === null || risk === '') return this.registerAtReception({name,notes});
    const numericRisk = Number(risk);
    if (!Number.isInteger(numericRisk) || numericRisk < 1 || numericRisk > 5) throw new Error('O risco deve estar entre 1 e 5.');
    const patient = this.registerAtReception({name,notes});
    return this.triagePatient(patient.id,numericRisk);
  }
  getPatient(id) { return this.patients.get(Number(id)); }
  reclassifyPatient(id, risk) {
    const p=this.getPatient(id), n=Number(risk);
    if (!p) throw new Error('Paciente não encontrado.');
    if (p.status!=='AGUARDANDO') throw new Error('Somente pacientes aguardando podem ser reclassificados.');
    if (!Number.isInteger(n)||n<1||n>5) throw new Error('O risco deve estar entre 1 e 5.');
    p.risk=n; p.triagedAt=this.now();
    if (!this.waitingHeap.update(p.id,{risk:n})) throw new Error('Não foi possível atualizar a prioridade na fila.');
    this.save(); return p;
  }
  cancelWaitingPatient(id) {
    const p=this.getPatient(id); if(!p) throw new Error('Paciente não encontrado.');
    if(!['AGUARDANDO','AGUARDANDO_TRIAGEM'].includes(p.status)) throw new Error('Este paciente não está aguardando.');
    if(p.status==='AGUARDANDO') this.waitingHeap.remove(p.id);
    p.status='CANCELADO'; p.cancelledAt=this.now(); this.save(); return p;
  }
  addDoctor({ name, license, room }) {
    const cleanName=String(name??'').trim(), cleanLicense=String(license??'').trim();
    if(!cleanName||!cleanLicense) throw new Error('Informe o nome e o registro profissional fictício.');
    if(this.doctors.values().some(d=>d.license.toLowerCase()===cleanLicense.toLowerCase())) throw new Error('Este registro profissional já está cadastrado.');
    const roomName=String(room??'').trim() || `Consultório ${String(this.nextDoctorId).padStart(2,'0')}`;
    if(this.doctors.values().some(d=>d.room.toLowerCase()===roomName.toLowerCase())) throw new Error('Este consultório já está atribuído a outro médico.');
    const doctor={id:this.nextDoctorId++,name:cleanName,license:cleanLicense,room:roomName,operationalStatus:'DISPONÍVEL',completedCount:0,lastAssignedAt:0,activeConsultationId:null};
    this.doctors.set(doctor.id,doctor); this.availableDoctors.push(doctor); this.save(); return doctor;
  }
  setDoctorAvailability(id,status) {
    const d=this.doctors.get(Number(id)); if(!d) throw new Error('Médico não encontrado.');
    if(!['DISPONÍVEL','INDISPONÍVEL'].includes(status)) throw new Error('Situação inválida.');
    if(d.activeConsultationId||d.operationalStatus==='EM_ATENDIMENTO') throw new Error('Não é possível alterar a disponibilidade durante um atendimento ou chamada.');
    if(d.operationalStatus===status) return d;
    if(status==='INDISPONÍVEL') this.availableDoctors.remove(d.id); else this.availableDoctors.push(d);
    d.operationalStatus=status; this.save(); return d;
  }
  dispatchAvailable() {
    const dispatched=[];
    while(!this.waitingHeap.isEmpty()&&!this.availableDoctors.isEmpty()) {
      dispatched.push(this.callNext());
    }
    if(dispatched.length) this.save();
    return dispatched;
  }
  callNext() {
    if(this.waitingHeap.isEmpty()) throw new Error('Não há pacientes triados aguardando.');
    if(this.availableDoctors.isEmpty()) throw new Error('Não há médicos/consultórios disponíveis. O paciente continua na fila.');
    const p=this.waitingHeap.peek(), d=this.availableDoctors.peek();
    if(!p||!d) throw new Error('Não foi possível selecionar paciente e consultório.');
    this.waitingHeap.pop(); this.availableDoctors.pop();
    const timestamp=this.now(); p.status='CHAMADO'; p.calledAt=timestamp;
    d.operationalStatus='RESERVADO'; d.lastAssignedAt=timestamp;
    const c={id:this.nextConsultationId++,patientId:p.id,patientName:p.name,doctorId:d.id,doctorName:d.name,room:d.room,risk:p.risk,calledAt:timestamp,startedAt:null,endedAt:null,callStatus:'CHAMADO',status:'EM_ATENDIMENTO'};
    d.activeConsultationId=c.id; this.consultations.push(c); this.save(); return c;
  }
  confirmRoomEntry(id) {
    const c=this.consultations.find(x=>x.id===Number(id));
    if(!c||c.status!=='EM_ATENDIMENTO'||c.callStatus!=='CHAMADO') throw new Error('Não existe uma chamada aguardando entrada no consultório.');
    const d=this.doctors.get(c.doctorId), p=this.getPatient(c.patientId);
    if(!d||!p||d.activeConsultationId!==c.id||d.operationalStatus!=='RESERVADO'||p.status!=='CHAMADO') throw new Error('Vínculo de chamada inconsistente.');
    p.status='EM_ATENDIMENTO'; d.operationalStatus='EM_ATENDIMENTO'; c.callStatus='EM_CONSULTORIO'; c.startedAt=this.now(); this.save(); return c;
  }
  undoCall(id) {
    const c=this.consultations.find(x=>x.id===Number(id));
    if(!c||c.status!=='EM_ATENDIMENTO'||c.callStatus!=='CHAMADO') throw new Error('Só é possível desfazer uma chamada ainda não iniciada.');
    const d=this.doctors.get(c.doctorId), p=this.getPatient(c.patientId);
    if(!d||!p||d.activeConsultationId!==c.id) throw new Error('Vínculo de chamada inconsistente.');
    c.status='DESFEITA'; c.endedAt=this.now(); c.callStatus='DESFEITA';
    p.status='AGUARDANDO'; delete p.dispatchBlockedUntil; p.calledAt=null;
    d.activeConsultationId=null; d.operationalStatus='DISPONÍVEL'; this.availableDoctors.push(d); this.waitingHeap.push(p); this.save(); return c;
  }
  finishConsultation(id,action='CONCLUÍDO') {
    const c=this.consultations.find(x=>x.id===Number(id));
    if(!c||c.status!=='EM_ATENDIMENTO') throw new Error('Atendimento em andamento não encontrado.');
    if(!['CONCLUÍDO','CANCELADO'].includes(action)) throw new Error('Ação inválida.');
    const d=this.doctors.get(c.doctorId), p=this.getPatient(c.patientId);
    if(!d||!p||d.activeConsultationId!==c.id) throw new Error('Inconsistência nos vínculos do atendimento.');
    if(action==='CONCLUÍDO' && c.callStatus!=='EM_CONSULTORIO') throw new Error('Confirme a entrada antes de concluir.');
    const t=this.now(); c.status=action; c.endedAt=t;
    p.status=action; d.activeConsultationId=null; d.operationalStatus='DISPONÍVEL';
    if(action==='CONCLUÍDO') d.completedCount++;
    this.availableDoctors.push(d); this.save(); return c;
  }
  getTriageQueue(){return this.getPatientsByArrival().filter(p=>p.status==='AGUARDANDO_TRIAGEM');}
  getWaitingPatients(){return this.waitingHeap.toArraySorted();}
  getPatientsByArrival(){return this.arrivalTree.toArray();}
  getActiveConsultations(){return this.consultations.filter(c=>c.status==='EM_ATENDIMENTO');}
  getCalledPatients(){return this.getActiveConsultations().filter(c=>c.callStatus==='CHAMADO').sort((a,b)=>a.calledAt-b.calledAt);}
  getRoomBoard(){return this.doctors.values().sort((a,b)=>a.room.localeCompare(b.room,'pt-BR')).map(d=>({doctor:d,consultation:this.consultations.find(c=>c.id===d.activeConsultationId)||null}));}
  getHistory(){return this.consultations.filter(c=>c.status!=='EM_ATENDIMENTO'&&c.status!=='DESFEITA').sort((a,b)=>(b.endedAt||b.calledAt)-(a.endedAt||a.calledAt));}
  getConsultationsByPatientId(id){return this.consultations.filter(c=>c.patientId===Number(id));}
  getConsultationsByDoctorId(id){return this.consultations.filter(c=>c.doctorId===Number(id));}
  getDoctorStats(){return this.doctors.values().sort((a,b)=>a.id-b.id).map(d=>({id:d.id,name:d.name,room:d.room,status:d.operationalStatus,completed:d.completedCount,cancelled:this.consultations.filter(c=>c.doctorId===d.id&&c.status==='CANCELADO').length,total:this.consultations.filter(c=>c.doctorId===d.id&&c.status!=='EM_ATENDIMENTO'&&c.status!=='DESFEITA').length,lastAssignedAt:d.lastAssignedAt}));}
  getSummary(){const ps=this.patients.values(),ds=this.doctors.values();return {reception:ps.filter(p=>p.status==='AGUARDANDO_TRIAGEM').length,waiting:ps.filter(p=>p.status==='AGUARDANDO').length,active:ps.filter(p=>['CHAMADO','EM_ATENDIMENTO'].includes(p.status)).length,called:this.getCalledPatients().length,completed:ps.filter(p=>p.status==='CONCLUÍDO').length,cancelled:ps.filter(p=>p.status==='CANCELADO').length,doctorsAvailable:ds.filter(d=>d.operationalStatus==='DISPONÍVEL').length,doctorsOccupied:ds.filter(d=>['RESERVADO','EM_ATENDIMENTO'].includes(d.operationalStatus)).length,doctorsUnavailable:ds.filter(d=>d.operationalStatus==='INDISPONÍVEL').length,doctorsTotal:ds.length,totalPatients:ps.length};}
  validateConsistency(){
    const errors=[],ps=this.patients.values(),ds=this.doctors.values(),tree=this.arrivalTree.toArray(),waiting=this.waitingHeap.toArraySorted(),available=this.availableDoctors.items,active=this.getActiveConsultations();
    const pids=new Set(ps.map(p=>p.id)),tids=new Set(tree.map(p=>p.id)),wids=new Set(waiting.map(p=>p.id)),aids=new Set(available.map(d=>d.id));
    if(pids.size!==ps.length||tids.size!==tree.length||tids.size!==ps.length)errors.push('Cadastro e árvore AVL cronológica possuem IDs duplicados ou divergentes.');
    for(const p of ps){if(!tids.has(p.id)||this.arrivalTree.findById(p.id)!==p)errors.push(`Paciente #${p.id} ausente da árvore AVL.`);if(p.status==='AGUARDANDO'&&!wids.has(p.id))errors.push(`Paciente #${p.id} aguardando ausente do heap.`);if(p.status!=='AGUARDANDO'&&wids.has(p.id))errors.push(`Paciente #${p.id} fora da fila, mas presente no heap.`);if(p.status==='AGUARDANDO_TRIAGEM'&&p.risk!==null)errors.push(`Paciente #${p.id} aguardando triagem possui risco atribuído.`);}
    const activeD=new Set(),activeP=new Set();
    for(const c of active){if(activeD.has(c.doctorId)||activeP.has(c.patientId))errors.push(`Consulta #${c.id} duplicou médico ou paciente.`);activeD.add(c.doctorId);activeP.add(c.patientId);const d=this.doctors.get(c.doctorId),p=this.getPatient(c.patientId);if(!d||d.activeConsultationId!==c.id||d.operationalStatus!==(c.callStatus==='CHAMADO'?'RESERVADO':'EM_ATENDIMENTO'))errors.push(`Médico inconsistente na consulta #${c.id}.`);if(!p||p.status!==(c.callStatus==='CHAMADO'?'CHAMADO':'EM_ATENDIMENTO'))errors.push(`Paciente inconsistente na consulta #${c.id}.`);if(!c.room)errors.push(`Consulta #${c.id} sem consultório.`);}
    if(aids.size!==available.length)errors.push('Heap de médicos contém duplicações.');
    for(const d of ds){const act=active.filter(c=>c.doctorId===d.id),completed=this.consultations.filter(c=>c.doctorId===d.id&&c.status==='CONCLUÍDO').length;if(['RESERVADO','EM_ATENDIMENTO'].includes(d.operationalStatus)&&!act.some(c=>c.id===d.activeConsultationId))errors.push(`Médico #${d.id} ocupado sem consulta.`);if(!['RESERVADO','EM_ATENDIMENTO'].includes(d.operationalStatus)&&d.activeConsultationId!=null)errors.push(`Médico #${d.id} possui vínculo ativo indevido.`);if(d.operationalStatus==='DISPONÍVEL'&&!aids.has(d.id))errors.push(`Médico #${d.id} disponível ausente do heap.`);if(d.operationalStatus!=='DISPONÍVEL'&&aids.has(d.id))errors.push(`Médico #${d.id} não disponível presente no heap.`);if(d.completedCount!==completed)errors.push(`Contador divergente do médico #${d.id}.`);}
    return {valid:errors.length===0,errors};
  }
}