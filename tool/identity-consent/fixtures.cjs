// Synthetic approvals for ephemeral test databases only.
const bytes=n=>Buffer.alloc(n,1);
async function approvePassenger(db,id){
 for(const kind of ['CI_FRONT','CI_BACK','SELFIE'])await db.query(`INSERT INTO verification_documents(owner_id,kind,ciphertext,iv,tag,mime,status)
  VALUES($1,$2,$3,$4,$5,'image/png','APPROVED') ON CONFLICT (owner_id,kind) WHERE vehicle_id IS NULL DO UPDATE SET status='APPROVED'`,[id,kind,bytes(8),bytes(12),bytes(16)]);
 await db.query(`INSERT INTO display_photos(owner_id,ciphertext,iv,tag,mime) VALUES($1,$2,$3,$4,'image/png')
  ON CONFLICT(owner_id) WHERE vehicle_id IS NULL DO NOTHING`,[id,bytes(8),bytes(12),bytes(16)]);
}
async function confirmWoman(db,id){
 await approvePassenger(db,id);
 await db.query("UPDATE users SET gender='FEMALE',gender_verified_at=now() WHERE id=$1",[id]);
}
module.exports={approvePassenger,confirmWoman};
