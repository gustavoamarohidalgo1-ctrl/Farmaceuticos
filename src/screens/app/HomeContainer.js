import { HomeScreen } from "../HomeScreen";

export function HomeContainer({ app, catalog, checkout, customer, productProps }) {
  return (
    <HomeScreen
      bestSellerProducts={catalog.bestSellerProducts}
      customer={customer.customer}
      favoriteProducts={catalog.favoriteProducts}
      featuredProducts={catalog.featuredProducts}
      frequentProducts={catalog.frequentProducts}
      notifications={app.notifications}
      offlineConflicts={app.offlineConflicts}
      offlineQueue={app.offlineQueue}
      offerProducts={catalog.offerProducts}
      onBrowse={() => app.setActiveTab("catalog")}
      productProps={productProps}
      styles={app.styles}
      syncStatus={app.syncStatus}
      theme={app.theme}
      totalUnits={checkout.totalUnits}
    />
  );
}
