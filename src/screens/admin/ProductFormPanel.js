import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { ToggleRow } from "../../components/common";

export function ProductFormPanel({
  adminProductForm,
  onChangeAdminForm,
  onResetAdminForm,
  onSaveProduct,
  styles,
  theme
}) {
  return (
    <View style={[styles.card, styles.adminForm]}>
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>
          {adminProductForm.id ? "Editar producto" : "Nuevo producto"}
        </Text>
        <TouchableOpacity style={styles.secondaryButton} onPress={onResetAdminForm}>
          <Ionicons name="refresh" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Limpiar</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        placeholder="Nombre"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={adminProductForm.name}
        onChangeText={(value) => onChangeAdminForm("name", value)}
      />
      <TextInput
        placeholder="Categoria"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={adminProductForm.category}
        onChangeText={(value) => onChangeAdminForm("category", value)}
      />
      <TextInput
        placeholder="Descripcion"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={adminProductForm.description}
        onChangeText={(value) => onChangeAdminForm("description", value)}
      />
      <TextInput
        placeholder="Sintomas separados por coma"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={adminProductForm.symptoms}
        onChangeText={(value) => onChangeAdminForm("symptoms", value)}
      />
      <View style={styles.twoColumns}>
        <TextInput
          keyboardType="numeric"
          placeholder="Precio"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={adminProductForm.price}
          onChangeText={(value) => onChangeAdminForm("price", value)}
        />
        <TextInput
          keyboardType="numeric"
          placeholder="Stock"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={adminProductForm.stock}
          onChangeText={(value) => onChangeAdminForm("stock", value)}
        />
      </View>
      <View style={styles.twoColumns}>
        <TextInput
          keyboardType="numeric"
          placeholder="Costo"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={adminProductForm.cost}
          onChangeText={(value) => onChangeAdminForm("cost", value)}
        />
        <TextInput
          autoCapitalize="none"
          placeholder="Codigo de barras"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={adminProductForm.barcode}
          onChangeText={(value) => onChangeAdminForm("barcode", value)}
        />
      </View>
      <View style={styles.twoColumns}>
        <TextInput
          placeholder="Etiqueta"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={adminProductForm.badge}
          onChangeText={(value) => onChangeAdminForm("badge", value)}
        />
        <TextInput
          placeholder="Promocion"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={adminProductForm.promo}
          onChangeText={(value) => onChangeAdminForm("promo", value)}
        />
      </View>
      <TextInput
        placeholder="URL de foto"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={adminProductForm.image}
        onChangeText={(value) => onChangeAdminForm("image", value)}
      />
      <TextInput
        multiline
        placeholder="Indicaciones"
        placeholderTextColor={theme.muted}
        style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]}
        value={adminProductForm.indications}
        onChangeText={(value) => onChangeAdminForm("indications", value)}
      />
      <TextInput
        multiline
        placeholder="Advertencias"
        placeholderTextColor={theme.muted}
        style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]}
        value={adminProductForm.warnings}
        onChangeText={(value) => onChangeAdminForm("warnings", value)}
      />

      {[
        ["Destacado", "featured"],
        ["Oferta", "offer"],
        ["Mas vendido", "bestSeller"],
        ["Requiere receta", "requiresPrescription"],
        ["Controlado", "controlled"]
      ].map(([label, key]) => (
        <ToggleRow
          key={key}
          label={label}
          value={adminProductForm[key]}
          onValueChange={(value) => onChangeAdminForm(key, value)}
          styles={styles}
          theme={theme}
        />
      ))}

      <TouchableOpacity style={styles.primaryButton} onPress={onSaveProduct} activeOpacity={0.86}>
        <Ionicons name="save" size={18} color={theme.primaryText} />
        <Text style={styles.primaryButtonText}>Guardar producto</Text>
      </TouchableOpacity>
    </View>
  );
}
