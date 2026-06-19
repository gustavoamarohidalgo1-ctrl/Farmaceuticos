export const lightTheme = {
  dark: false,
  bg: "#f5faf8",
  surface: "#ffffff",
  surfaceAlt: "#eef8f5",
  border: "#d6e7e2",
  text: "#102a43",
  muted: "#667085",
  subtle: "#eef2f6",
  primary: "#0f766e",
  primaryText: "#ffffff",
  accent: "#c2410c",
  danger: "#b42318",
  warning: "#b45309",
  info: "#2563eb",
  success: "#15803d",
  orangeSoft: "#fff7ed",
  redSoft: "#fef2f2",
  blueSoft: "#eff6ff",
  greenSoft: "#e8f6f3",
  shadow: "#c6d8d2"
};

export const darkTheme = {
  dark: true,
  bg: "#0f172a",
  surface: "#162033",
  surfaceAlt: "#102a34",
  border: "#334155",
  text: "#f8fafc",
  muted: "#cbd5e1",
  subtle: "#1e293b",
  primary: "#2dd4bf",
  primaryText: "#042f2e",
  accent: "#fb923c",
  danger: "#f87171",
  warning: "#fbbf24",
  info: "#93c5fd",
  success: "#86efac",
  orangeSoft: "#3b2416",
  redSoft: "#3b171b",
  blueSoft: "#172554",
  greenSoft: "#123c36",
  shadow: "#020617"
};

export function createStyles(theme) {
  return {
    safeArea: {
      flex: 1,
      backgroundColor: theme.bg
    },
    authContainer: {
      flexGrow: 1,
      justifyContent: "center",
      padding: 20
    },
    appFrame: {
      flex: 1,
      backgroundColor: theme.bg
    },
    webShell: {
      flexDirection: "row"
    },
    webSidebar: {
      backgroundColor: theme.surface,
      borderRightColor: theme.border,
      borderRightWidth: 1,
      gap: 18,
      padding: 16,
      width: 220
    },
    webMain: {
      flex: 1
    },
    scrollContent: {
      padding: 18,
      paddingBottom: 22
    },
    webContent: {
      alignSelf: "center",
      maxWidth: 1180,
      width: "100%"
    },
    tabBar: {
      flexDirection: "row",
      backgroundColor: theme.surface,
      borderTopColor: theme.border,
      borderTopWidth: 1,
      paddingHorizontal: 6,
      paddingTop: 8,
      paddingBottom: 8
    },
    tabButton: {
      alignItems: "center",
      borderRadius: 8,
      flex: 1,
      gap: 3,
      height: 56,
      justifyContent: "center"
    },
    tabButtonActive: {
      backgroundColor: theme.greenSoft
    },
    tabLabel: {
      color: theme.muted,
      fontSize: 11,
      fontWeight: "800"
    },
    tabLabelActive: {
      color: theme.primary
    },
    sidebarButton: {
      alignItems: "center",
      borderRadius: 8,
      flexDirection: "row",
      gap: 10,
      minHeight: 44,
      paddingHorizontal: 12
    },
    sidebarButtonActive: {
      backgroundColor: theme.greenSoft
    },
    sidebarButtonText: {
      color: theme.muted,
      flex: 1,
      fontSize: 13,
      fontWeight: "900"
    },
    sidebarButtonTextActive: {
      color: theme.primary
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
      marginBottom: 16
    },
    headerText: {
      flex: 1
    },
    kicker: {
      color: theme.primary,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    title: {
      color: theme.text,
      fontSize: 30,
      fontWeight: "900",
      marginTop: 4
    },
    subtitle: {
      color: theme.muted,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 5
    },
    logo: {
      alignItems: "center",
      backgroundColor: theme.primary,
      borderRadius: 18,
      height: 58,
      justifyContent: "center",
      width: 58
    },
    card: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      padding: 14
    },
    row: {
      alignItems: "center",
      flexDirection: "row"
    },
    rowBetween: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    wrapRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8
    },
    gapList: {
      gap: 12
    },
    sectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 10,
      marginTop: 8
    },
    sectionTitle: {
      color: theme.text,
      fontSize: 19,
      fontWeight: "900"
    },
    sectionMeta: {
      color: theme.muted,
      fontSize: 12,
      fontWeight: "700"
    },
    smallText: {
      color: theme.muted,
      fontSize: 13,
      lineHeight: 19
    },
    bodyText: {
      color: theme.text,
      fontSize: 14,
      lineHeight: 20
    },
    strongText: {
      color: theme.text,
      fontSize: 15,
      fontWeight: "900"
    },
    input: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      color: theme.text,
      fontSize: 15,
      minHeight: 48,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    searchBox: {
      alignItems: "center",
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: "row",
      gap: 10,
      height: 52,
      paddingHorizontal: 14
    },
    searchInput: {
      color: theme.text,
      flex: 1,
      fontSize: 16,
      height: "100%"
    },
    chip: {
      alignItems: "center",
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: "row",
      gap: 6,
      minHeight: 38,
      justifyContent: "center",
      paddingHorizontal: 13
    },
    chipActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary
    },
    chipText: {
      color: theme.muted,
      fontSize: 13,
      fontWeight: "800"
    },
    chipTextActive: {
      color: theme.primaryText
    },
    primaryButton: {
      alignItems: "center",
      backgroundColor: theme.primary,
      borderRadius: 8,
      flexDirection: "row",
      gap: 8,
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: 14
    },
    primaryButtonText: {
      color: theme.primaryText,
      fontSize: 15,
      fontWeight: "900"
    },
    secondaryButton: {
      alignItems: "center",
      backgroundColor: theme.greenSoft,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: "row",
      gap: 7,
      minHeight: 42,
      justifyContent: "center",
      paddingHorizontal: 12
    },
    secondaryButtonText: {
      color: theme.primary,
      fontSize: 13,
      fontWeight: "900"
    },
    dangerButton: {
      backgroundColor: theme.redSoft,
      borderColor: theme.danger
    },
    disabledButton: {
      opacity: 0.55
    },
    infoGrid: {
      flexDirection: "row",
      gap: 10,
      marginBottom: 16
    },
    infoTile: {
      flex: 1,
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      minHeight: 88,
      padding: 12
    },
    infoLabel: {
      color: theme.muted,
      fontSize: 12,
      marginTop: 8
    },
    infoValue: {
      color: theme.text,
      fontSize: 14,
      fontWeight: "900",
      marginTop: 3
    },
    productCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      overflow: "hidden"
    },
    productImage: {
      backgroundColor: theme.subtle,
      height: 132,
      width: "100%"
    },
    productBody: {
      padding: 13
    },
    productName: {
      color: theme.text,
      fontSize: 17,
      fontWeight: "900",
      lineHeight: 22
    },
    productDescription: {
      color: theme.muted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 5
    },
    productPrice: {
      color: theme.text,
      fontSize: 20,
      fontWeight: "900"
    },
    badge: {
      alignItems: "center",
      backgroundColor: theme.orangeSoft,
      borderRadius: 8,
      flexDirection: "row",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 5
    },
    badgeText: {
      color: theme.accent,
      fontSize: 11,
      fontWeight: "900"
    },
    imageBadge: {
      position: "absolute",
      right: 10,
      top: 10
    },
    favoriteButton: {
      alignItems: "center",
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      height: 38,
      justifyContent: "center",
      left: 10,
      position: "absolute",
      top: 10,
      width: 38
    },
    stepper: {
      alignItems: "center",
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: "row",
      height: 40
    },
    stepperButton: {
      alignItems: "center",
      height: 38,
      justifyContent: "center",
      width: 38
    },
    stepperValue: {
      color: theme.text,
      fontSize: 16,
      fontWeight: "900",
      minWidth: 26,
      textAlign: "center"
    },
    rail: {
      gap: 12,
      paddingRight: 4
    },
    railCard: {
      width: 230
    },
    catalogGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12
    },
    catalogGridItem: {
      flexBasis: 270,
      flexGrow: 1,
      maxWidth: 360,
      minWidth: 250
    },
    checkoutShell: {
      alignItems: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12
    },
    checkoutMain: {
      flex: 2,
      minWidth: 300
    },
    checkoutAside: {
      flex: 1,
      minWidth: 280
    },
    checkoutStepRail: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8
    },
    checkoutStep: {
      alignItems: "center",
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: "row",
      gap: 7,
      minHeight: 40,
      paddingHorizontal: 12
    },
    checkoutStepActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary
    },
    checkoutStepLocked: {
      opacity: 0.6
    },
    dashboardGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10
    },
    dashboardAlert: {
      backgroundColor: theme.surfaceAlt,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexGrow: 1,
      minHeight: 86,
      minWidth: 210,
      padding: 12
    },
    dashboardAlertActive: {
      borderColor: theme.primary,
      borderWidth: 2
    },
    validationBox: {
      backgroundColor: theme.redSoft,
      borderColor: theme.danger,
      borderRadius: 8,
      borderWidth: 1,
      padding: 12
    },
    validationText: {
      color: theme.danger,
      flex: 1,
      fontSize: 13,
      fontWeight: "800",
      marginLeft: 8
    },
    iconButton: {
      alignItems: "center",
      height: 36,
      justifyContent: "center",
      width: 36
    },
    orderWorkspace: {
      alignItems: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12
    },
    orderTablePane: {
      flex: 2,
      minWidth: 520
    },
    orderDetailPane: {
      flex: 1,
      minWidth: 320
    },
    orderPrescriptionPane: {
      backgroundColor: theme.orangeSoft,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      padding: 12
    },
    orderTableHeader: {
      alignItems: "center",
      borderBottomColor: theme.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: 8,
      paddingBottom: 8
    },
    orderTableRow: {
      alignItems: "center",
      borderBottomColor: theme.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: 8,
      minHeight: 48,
      paddingVertical: 8
    },
    orderTableRowActive: {
      backgroundColor: theme.greenSoft
    },
    orderTableCell: {
      color: theme.text,
      flex: 1,
      fontSize: 13,
      fontWeight: "800"
    },
    orderTableCellSmall: {
      color: theme.muted,
      fontSize: 12,
      fontWeight: "900",
      width: 54
    },
    timeline: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8
    },
    timelineItem: {
      alignItems: "center",
      flexDirection: "row",
      gap: 6
    },
    timelineDot: {
      backgroundColor: theme.border,
      borderRadius: 8,
      height: 12,
      width: 12
    },
    timelineDotActive: {
      backgroundColor: theme.primary
    },
    cartItem: {
      borderBottomColor: theme.border,
      borderBottomWidth: 1,
      gap: 10,
      paddingVertical: 12
    },
    totalRow: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 10
    },
    totalLabel: {
      color: theme.muted,
      fontSize: 14,
      fontWeight: "800"
    },
    totalValue: {
      color: theme.text,
      fontSize: 22,
      fontWeight: "900"
    },
    statusPill: {
      alignItems: "center",
      alignSelf: "flex-start",
      backgroundColor: theme.blueSoft,
      borderRadius: 8,
      flexDirection: "row",
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 5
    },
    statusText: {
      color: theme.info,
      fontSize: 11,
      fontWeight: "900"
    },
    modalOverlay: {
      backgroundColor: "rgba(15, 23, 42, 0.55)",
      flex: 1,
      justifyContent: "flex-end"
    },
    modalPanel: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      maxHeight: "88%",
      padding: 18
    },
    modalImage: {
      backgroundColor: theme.subtle,
      borderRadius: 8,
      height: 180,
      width: "100%"
    },
    adminForm: {
      gap: 10
    },
    twoColumns: {
      flexDirection: "row",
      gap: 10
    },
    flexOne: {
      flex: 1
    },
    previewImage: {
      backgroundColor: theme.subtle,
      borderRadius: 8,
      height: 170,
      width: "100%"
    },
    notificationDot: {
      alignItems: "center",
      backgroundColor: theme.accent,
      borderRadius: 8,
      minWidth: 18,
      paddingHorizontal: 5,
      paddingVertical: 2
    },
    notificationText: {
      color: "#ffffff",
      fontSize: 10,
      fontWeight: "900"
    }
  };
}
