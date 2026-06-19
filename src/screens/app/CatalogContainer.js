import { CatalogScreen } from "../CatalogScreen";

export function CatalogContainer({ app, catalog, productProps }) {
  return (
    <CatalogScreen
      activeCategory={catalog.activeCategory}
      activeLaboratory={catalog.activeLaboratory}
      activeSymptom={catalog.activeSymptom}
      categories={catalog.categories}
      catalogFilter={catalog.catalogFilter}
      filteredProducts={catalog.filteredProducts}
      laboratoryOptions={catalog.laboratoryOptions}
      maxPrice={catalog.maxPrice}
      productProps={productProps}
      query={catalog.query}
      searchSuggestions={catalog.searchSuggestions}
      setActiveCategory={catalog.setActiveCategory}
      setActiveLaboratory={catalog.setActiveLaboratory}
      setActiveSymptom={catalog.setActiveSymptom}
      setCatalogFilter={catalog.setCatalogFilter}
      setMaxPrice={catalog.setMaxPrice}
      setQuery={catalog.setQuery}
      styles={app.styles}
      symptomOptions={catalog.symptomOptions}
      theme={app.theme}
    />
  );
}
