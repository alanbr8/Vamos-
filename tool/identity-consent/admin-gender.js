
// Women-only access needs an administrator to compare the declared value with the identity card.
const genderNames={MALE:'Hombre',FEMALE:'Mujer'};
function genderText(user){
  if(!user.gender)return 'Hombre/Mujer: sin declarar';
  return `${genderNames[user.gender]}: ${user.genderVerified?'confirmado':user.identityVerified?'por confirmar':'declarado, falta aprobar carnet y selfie'}`;
}
function genderActions(user){
  if(!user.gender||!user.identityVerified)return [];
  const other=user.gender==='FEMALE'?'MALE':'FEMALE';
  const actions=[button(`Corregir a ${genderNames[other]}`,()=>confirmGender(user,other),'secondary')];
  if(!user.genderVerified)actions.unshift(button(`Confirmar ${genderNames[user.gender]}`,()=>confirmGender(user,user.gender)));
  return actions;
}
async function confirmGender(user,gender){
  if(!confirm(`¿Revisaste el carnet y la selfie de ${user.firstName} ${user.lastName} y confirmas el dato ${genderNames[gender]}?`))return;
  await request(`/admin/users/${user.id}/gender`,{method:'PATCH',body:JSON.stringify({gender})});
  await loadUsers();showMessage('Dato confirmado. El cambio quedó registrado en Auditoría.');
}
