import { useState } from "react";

import { todayLabel } from "../utils";

export function useNotifications() {
  const [notifications, setNotifications] = useState([
    {
      id: "welcome",
      message: "Bienvenido a Farmacia Vida.",
      date: todayLabel()
    }
  ]);

  function pushNotification(message) {
    setNotifications((current) =>
      [{ id: `${Date.now()}`, message, date: todayLabel() }, ...current].slice(0, 8)
    );
  }

  return {
    notifications,
    pushNotification,
    setNotifications
  };
}
