import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";

import { Chip } from "../components/common";

export function AuthScreen({
  authForm,
  authMode,
  darkMode,
  onAuth,
  onChange,
  onSetAuthMode,
  onToggleDarkMode,
  styles,
  theme
}) {
  const isRegister = authMode === "register";

  return (
    <SafeAreaView style={styles.safeArea}>
      <ExpoStatusBar style={darkMode ? "light" : "dark"} />
      <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
      <ScrollView contentContainerStyle={styles.authContainer} keyboardShouldPersistTaps="handled">
        <View style={[styles.header, { marginBottom: 26 }]}>
          <View style={styles.headerText}>
            <Text style={styles.kicker}>Farmacia online</Text>
            <Text style={styles.title}>Farmacia Vida</Text>
            <Text style={styles.subtitle}>Pedidos, recetas y delivery en un solo lugar.</Text>
          </View>
          <View style={styles.logo}>
            <Ionicons name="medical" size={30} color={theme.primaryText} />
          </View>
        </View>

        <View style={[styles.card, styles.gapList]}>
          <View style={styles.wrapRow}>
            <Chip
              active={authMode === "login"}
              icon="log-in"
              label="Ingresar"
              onPress={() => onSetAuthMode("login")}
              styles={styles}
              theme={theme}
            />
            <Chip
              active={authMode === "register"}
              icon="person-add"
              label="Registro"
              onPress={() => onSetAuthMode("register")}
              styles={styles}
              theme={theme}
            />
          </View>

          {isRegister && (
            <TextInput
              placeholder="Nombre completo"
              placeholderTextColor={theme.muted}
              style={styles.input}
              value={authForm.name}
              onChangeText={(value) => onChange("name", value)}
            />
          )}
          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Correo"
            placeholderTextColor={theme.muted}
            style={styles.input}
            value={authForm.email}
            onChangeText={(value) => onChange("email", value)}
          />
          <TextInput
            placeholder="Contrasena"
            placeholderTextColor={theme.muted}
            secureTextEntry
            style={styles.input}
            value={authForm.password}
            onChangeText={(value) => onChange("password", value)}
          />
          {!isRegister && (
            <TextInput
              keyboardType="number-pad"
              placeholder="Codigo 2FA si aplica"
              placeholderTextColor={theme.muted}
              style={styles.input}
              value={authForm.twoFactorCode}
              onChangeText={(value) => onChange("twoFactorCode", value)}
            />
          )}
          {isRegister && (
            <>
              <TextInput
                keyboardType="phone-pad"
                placeholder="Telefono"
                placeholderTextColor={theme.muted}
                style={styles.input}
                value={authForm.phone}
                onChangeText={(value) => onChange("phone", value)}
              />
              <TextInput
                placeholder="Direccion de entrega"
                placeholderTextColor={theme.muted}
                style={styles.input}
                value={authForm.address}
                onChangeText={(value) => onChange("address", value)}
              />
            </>
          )}

          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <Ionicons name={darkMode ? "moon" : "sunny"} size={18} color={theme.primary} />
              <Text style={[styles.strongText, { marginLeft: 8 }]}>Modo oscuro</Text>
            </View>
            <Switch
              value={darkMode}
              onValueChange={onToggleDarkMode}
              thumbColor={darkMode ? theme.primary : "#ffffff"}
              trackColor={{ false: theme.border, true: theme.primary }}
            />
          </View>

          <TouchableOpacity style={styles.primaryButton} onPress={onAuth} activeOpacity={0.86}>
            <Ionicons name="checkmark-circle" size={19} color={theme.primaryText} />
            <Text style={styles.primaryButtonText}>{isRegister ? "Crear cuenta" : "Entrar"}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
