import { ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Chip, ProductCard, ScreenHeader } from "../components/common";

export function CatalogScreen({
  activeCategory,
  activeLaboratory,
  activeSymptom,
  categories,
  catalogFilter,
  filteredProducts,
  laboratoryOptions,
  maxPrice,
  productProps,
  query,
  searchSuggestions,
  setActiveCategory,
  setActiveLaboratory,
  setActiveSymptom,
  setCatalogFilter,
  setMaxPrice,
  setQuery,
  styles,
  symptomOptions,
  theme
}) {
  return (
    <View style={styles.gapList}>
      <ScreenHeader
        kicker="Catalogo"
        title="Categorias"
        subtitle="Busca por nombre, categoria o sintoma."
        icon="grid"
        styles={styles}
        theme={theme}
      />

      <View style={styles.searchBox}>
        <Ionicons name="search" size={20} color={theme.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Medicamento, sintoma, principio activo o laboratorio"
          placeholderTextColor={theme.muted}
          style={styles.searchInput}
        />
      </View>

      {!!searchSuggestions.length && (
        <View style={styles.wrapRow}>
          {searchSuggestions.map((suggestion) => (
            <Chip
              key={suggestion}
              icon="sparkles"
              label={suggestion}
              onPress={() => setQuery(suggestion)}
              styles={styles}
              theme={theme}
            />
          ))}
        </View>
      )}

      <View style={styles.twoColumns}>
        <View style={[styles.searchBox, styles.flexOne]}>
          <Ionicons name="cash" size={18} color={theme.muted} />
          <TextInput
            value={maxPrice}
            onChangeText={setMaxPrice}
            keyboardType="numeric"
            placeholder="Precio max."
            placeholderTextColor={theme.muted}
            style={styles.searchInput}
          />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {[
          "Todos",
          "Disponible",
          "Sin stock",
          "Receta",
          "Controlado",
          "Oferta",
          "Destacado",
          "Mas vendido"
        ].map((filter) => (
          <Chip
            key={filter}
            active={catalogFilter === filter}
            icon={
              filter === "Disponible"
                ? "checkmark-circle"
                : filter === "Sin stock"
                  ? "alert-circle"
                  : filter === "Receta"
                    ? "document-text"
                    : filter === "Controlado"
                      ? "shield-checkmark"
                      : filter === "Oferta"
                        ? "pricetag"
                        : filter === "Destacado"
                          ? "star"
                          : filter === "Mas vendido"
                            ? "trending-up"
                            : "options"
            }
            label={filter}
            onPress={() => setCatalogFilter(filter)}
            styles={styles}
            theme={theme}
          />
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {categories.map((category) => (
          <Chip
            key={category}
            active={activeCategory === category}
            label={category}
            onPress={() => setActiveCategory(category)}
            styles={styles}
            theme={theme}
          />
        ))}
      </ScrollView>

      {laboratoryOptions.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rail}
        >
          {laboratoryOptions.map((laboratory) => (
            <Chip
              key={laboratory}
              active={activeLaboratory === laboratory}
              icon={laboratory === "Todos" ? "business" : "flask"}
              label={laboratory}
              onPress={() => setActiveLaboratory(laboratory)}
              styles={styles}
              theme={theme}
            />
          ))}
        </ScrollView>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {symptomOptions.map((symptom) => (
          <Chip
            key={symptom}
            active={activeSymptom === symptom}
            icon={symptom === "Todos" ? "sparkles" : "medkit"}
            label={symptom}
            onPress={() => setActiveSymptom(symptom)}
            styles={styles}
            theme={theme}
          />
        ))}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Productos</Text>
        <Text style={styles.sectionMeta}>{filteredProducts.length} resultados</Text>
      </View>

      <View style={styles.catalogGrid}>
        {filteredProducts.map((product) => (
          <View key={product.id} style={styles.catalogGridItem}>
            <ProductCard product={product} {...productProps} />
          </View>
        ))}
      </View>
    </View>
  );
}
