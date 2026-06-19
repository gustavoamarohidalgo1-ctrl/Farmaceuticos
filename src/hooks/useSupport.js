import { useState } from "react";
import { Alert } from "react-native";

import { api } from "../api";
import { todayLabel } from "../utils";

export function useSupport({ apiToken, pushNotification }) {
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportTickets, setSupportTickets] = useState([]);

  async function createSupportTicket() {
    if (!supportSubject.trim() || !supportMessage.trim()) {
      Alert.alert("Soporte", "Ingresa asunto y mensaje.");
      return;
    }
    if (apiToken) {
      try {
        const response = await api.createSupportTicket(apiToken, {
          subject: supportSubject,
          message: supportMessage
        });
        setSupportTickets((current) => [response.ticket, ...current]);
        setSupportSubject("");
        setSupportMessage("");
        pushNotification("Ticket enviado a soporte.");
        return;
      } catch (error) {
        Alert.alert("Soporte", error.message);
      }
    }
    const localTicket = {
      id: `ticket-local-${Date.now()}`,
      subject: supportSubject,
      message: supportMessage,
      status: "Abierto",
      replies: [],
      createdAt: todayLabel()
    };
    setSupportTickets((current) => [localTicket, ...current]);
    setSupportSubject("");
    setSupportMessage("");
  }

  return {
    createSupportTicket,
    setSupportMessage,
    setSupportSubject,
    setSupportTickets,
    supportMessage,
    supportSubject,
    supportTickets
  };
}
