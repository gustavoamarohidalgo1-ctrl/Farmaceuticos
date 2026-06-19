import { useState } from "react";

export function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export function useAuth({ enableDemoAccounts, initialCustomer }) {
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    ...initialCustomer,
    password: enableDemoAccounts ? "123456" : "",
    twoFactorCode: ""
  });

  function updateAuthForm(field, value) {
    setAuthForm((current) => ({ ...current, [field]: value }));
  }

  return {
    authForm,
    authMode,
    setAuthMode,
    updateAuthForm
  };
}
