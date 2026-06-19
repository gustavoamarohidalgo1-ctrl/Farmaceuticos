import { useMemo, useState } from "react";

import { getAvailableStock } from "../domain/pharmacyData";
import { normalizeText } from "../utils";

const symptomSynonyms = {
  "dolor cabeza": ["cabeza", "cefalea", "migraña", "fiebre", "paracetamol"],
  cefalea: ["cabeza", "dolor", "paracetamol"],
  calentura: ["fiebre", "temperatura", "paracetamol", "termometro"],
  resfrio: ["gripe", "congestion", "tos", "vitamina"],
  "nariz tapada": ["congestion", "gripe"],
  diarrea: ["deshidratacion", "suero", "sales"],
  alergia: ["rinitis", "estornudos", "loratadina"]
};

function expandedSearchTerms(query) {
  const normalizedQuery = normalizeText(query);
  const expanded = new Set([normalizedQuery]);
  Object.entries(symptomSynonyms).forEach(([term, aliases]) => {
    if (normalizedQuery.includes(normalizeText(term))) {
      aliases.forEach((alias) => expanded.add(normalizeText(alias)));
    }
  });
  return [...expanded].filter(Boolean);
}

export function useCatalogData({ orderCounts, products }) {
  const [favorites, setFavorites] = useState({
    paracetamol: true,
    "vitamina-c": true
  });
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("Todos");
  const [activeSymptom, setActiveSymptom] = useState("Todos");
  const [activeLaboratory, setActiveLaboratory] = useState("Todos");
  const [catalogFilter, setCatalogFilter] = useState("Todos");
  const [maxPrice, setMaxPrice] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(null);

  const categories = useMemo(
    () => ["Todos", ...new Set(products.map((product) => product.category))],
    [products]
  );
  const symptomOptions = useMemo(
    () => ["Todos", ...new Set(products.flatMap((product) => product.symptoms))],
    [products]
  );
  const laboratoryOptions = useMemo(
    () => ["Todos", ...new Set(products.map((product) => product.laboratory).filter(Boolean))],
    [products]
  );
  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) || null,
    [products, selectedProductId]
  );
  const relatedProducts = useMemo(() => {
    if (!selectedProduct) {
      return [];
    }
    return products
      .filter(
        (product) =>
          product.id !== selectedProduct.id &&
          ((selectedProduct.equivalents || []).includes(product.id) ||
            (product.equivalents || []).includes(selectedProduct.id) ||
            (product.activeIngredient &&
              product.activeIngredient === selectedProduct.activeIngredient) ||
            product.category === selectedProduct.category ||
            product.symptoms.some((symptom) => selectedProduct.symptoms.includes(symptom)))
      )
      .slice(0, 4);
  }, [products, selectedProduct]);
  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeText(query);
    const queryTerms = expandedSearchTerms(query);
    const priceLimit = Number(maxPrice);
    return products.filter((product) => {
      const matchesCategory = activeCategory === "Todos" || product.category === activeCategory;
      const matchesSymptom = activeSymptom === "Todos" || product.symptoms.includes(activeSymptom);
      const matchesLaboratory =
        activeLaboratory === "Todos" || product.laboratory === activeLaboratory;
      const matchesCatalogFilter =
        catalogFilter === "Todos" ||
        (catalogFilter === "Disponible" && getAvailableStock(product) > 0) ||
        (catalogFilter === "Sin stock" && getAvailableStock(product) === 0) ||
        (catalogFilter === "Receta" && product.requiresPrescription) ||
        (catalogFilter === "Controlado" && product.controlled) ||
        (catalogFilter === "Oferta" && product.offer) ||
        (catalogFilter === "Destacado" && product.featured) ||
        (catalogFilter === "Mas vendido" && product.bestSeller);
      const matchesPrice =
        !maxPrice || Number.isNaN(priceLimit) || Number(product.price) <= priceLimit;
      const searchable = normalizeText(
        [
          product.name,
          product.category,
          product.description,
          product.activeIngredient,
          product.laboratory,
          product.synonyms.join(" "),
          product.contraindications.join(" "),
          product.equivalents.join(" "),
          product.symptoms.join(" "),
          product.indications,
          product.warnings
        ].join(" ")
      );
      const matchesQuery =
        !normalizedQuery || queryTerms.some((term) => term && searchable.includes(term));
      return (
        matchesCategory &&
        matchesSymptom &&
        matchesLaboratory &&
        matchesCatalogFilter &&
        matchesPrice &&
        matchesQuery
      );
    });
  }, [activeCategory, activeLaboratory, activeSymptom, catalogFilter, maxPrice, products, query]);
  const searchSuggestions = useMemo(() => {
    const normalizedQuery = normalizeText(query);
    const candidates = products.flatMap((product) => [
      product.name,
      product.activeIngredient,
      product.laboratory,
      product.category,
      ...product.symptoms,
      ...product.synonyms,
      ...product.contraindications
    ]);
    return [...new Set(candidates.filter(Boolean))]
      .filter((candidate) => {
        const normalized = normalizeText(candidate);
        return normalizedQuery ? normalized.includes(normalizedQuery) : normalized.length > 2;
      })
      .slice(0, 8);
  }, [products, query]);
  const favoriteProducts = products.filter((product) => favorites[product.id]);
  const frequentProducts = products
    .filter((product) => favorites[product.id] || orderCounts[product.id])
    .slice(0, 6);
  const featuredProducts = products.filter((product) => product.featured).slice(0, 6);
  const offerProducts = products.filter((product) => product.offer).slice(0, 6);
  const bestSellerProducts = products.filter((product) => product.bestSeller).slice(0, 6);

  function toggleFavorite(productId) {
    setFavorites((current) => ({
      ...current,
      [productId]: !current[productId]
    }));
  }

  return {
    activeCategory,
    activeLaboratory,
    activeSymptom,
    bestSellerProducts,
    catalogFilter,
    categories,
    favoriteProducts,
    favorites,
    featuredProducts,
    filteredProducts,
    frequentProducts,
    laboratoryOptions,
    maxPrice,
    offerProducts,
    query,
    relatedProducts,
    searchSuggestions,
    selectedProduct,
    selectedProductId,
    setActiveCategory,
    setActiveLaboratory,
    setActiveSymptom,
    setCatalogFilter,
    setFavorites,
    setMaxPrice,
    setQuery,
    setSelectedProductId,
    symptomOptions,
    toggleFavorite
  };
}
