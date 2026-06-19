export function applyRemoteUserState({
  initialCustomer,
  nextRefreshToken,
  pushNotification,
  setApiStatus,
  setApiToken,
  setCurrentUserId,
  setCustomer,
  setRefreshToken,
  setUsers,
  token,
  user,
  writeSecureSession
}) {
  const localUser = {
    customer: user.customer,
    email: user.email,
    id: user.id,
    password: "",
    role: user.role
  };
  setUsers((current) => {
    const exists = current.some((item) => item.id === localUser.id);
    return exists
      ? current.map((item) => (item.id === localUser.id ? { ...item, ...localUser } : item))
      : [localUser, ...current];
  });
  setCurrentUserId(localUser.id);
  setCustomer(localUser.customer || initialCustomer);
  setApiToken(token);
  setRefreshToken(nextRefreshToken);
  setApiStatus("remote");
  writeSecureSession({ refreshToken: nextRefreshToken, token, user: localUser }).catch(() => {
    pushNotification("Sesion remota activa, pero no se pudo guardar en almacenamiento seguro.");
  });
  return localUser;
}
