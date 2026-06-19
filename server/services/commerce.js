function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function getProduct(data, id) {
  return (data.products || []).find((product) => product.id === id);
}

function isWithinTimeWindow(promotion, now = new Date()) {
  if (!promotion.active) {
    return false;
  }
  if (promotion.startAt && new Date(promotion.startAt) > now) {
    return false;
  }
  if (promotion.endAt && new Date(promotion.endAt) < now) {
    return false;
  }
  if (Array.isArray(promotion.daysOfWeek) && promotion.daysOfWeek.length) {
    const day = now.getDay();
    if (!promotion.daysOfWeek.includes(day)) {
      return false;
    }
  }
  if (promotion.hours?.from && promotion.hours?.to) {
    const current = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    if (current < promotion.hours.from || current > promotion.hours.to) {
      return false;
    }
  }
  return true;
}

function promotionMatchesProduct(promotion, product, branchId = "") {
  if (!product) {
    return false;
  }
  if (
    Array.isArray(promotion.branchIds) &&
    promotion.branchIds.length &&
    !promotion.branchIds.includes(branchId)
  ) {
    return false;
  }
  if (Array.isArray(promotion.productIds) && promotion.productIds.length) {
    return promotion.productIds.includes(product.id);
  }
  if (promotion.category) {
    return product.category === promotion.category;
  }
  if (promotion.laboratory) {
    return normalizeText(product.laboratory) === normalizeText(promotion.laboratory);
  }
  return true;
}

function itemDiscountForPromotion(promotion, item, product) {
  if (promotion.type === "buy_x_get_y") {
    const buyQuantity = Number(promotion.buyQuantity || 1);
    const getQuantity = Number(promotion.getQuantity || 1);
    const groupSize = buyQuantity + getQuantity;
    const freeUnits = Math.floor(Number(item.quantity || 0) / groupSize) * getQuantity;
    return money(freeUnits * Number(item.price || product.price || 0));
  }
  if (promotion.type === "second_unit_percent") {
    const discountedUnits = Math.floor(Number(item.quantity || 0) / 2);
    const percent = Number(promotion.percent || 0);
    return money(discountedUnits * Number(item.price || product.price || 0) * (percent / 100));
  }
  if (["category_percent", "laboratory_percent", "branch_percent"].includes(promotion.type)) {
    const percent = Number(promotion.percent || 0);
    return money(Number(item.price || 0) * Number(item.quantity || 0) * (percent / 100));
  }
  return 0;
}

function packDiscount(data, promotion, items) {
  const productIds = promotion.productIds || [];
  if (!productIds.length) {
    return 0;
  }
  const hasPack = productIds.every((productId) => {
    const item = items.find((entry) => entry.id === productId);
    return Number(item?.quantity || 0) >= Number(promotion.minQuantity || 1);
  });
  if (!hasPack) {
    return 0;
  }
  const packSubtotal = items
    .filter((item) => productIds.includes(item.id))
    .reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
  if (promotion.discountType === "percent") {
    return money(packSubtotal * (Number(promotion.discountValue || 0) / 100));
  }
  return money(promotion.discountValue || 0);
}

function applyAutomaticPromotions(data, items, options = {}) {
  const promotions = [];
  let discount = 0;
  (data.promotions || [])
    .filter((promotion) => isWithinTimeWindow(promotion))
    .forEach((promotion) => {
      let promotionDiscount = 0;
      if (promotion.type === "pack") {
        promotionDiscount = packDiscount(data, promotion, items);
      } else {
        items.forEach((item) => {
          const product = getProduct(data, item.id);
          if (promotionMatchesProduct(promotion, product, options.branchId)) {
            promotionDiscount += itemDiscountForPromotion(promotion, item, product);
          }
        });
      }
      promotionDiscount = money(
        Math.min(
          promotionDiscount,
          items.reduce((sum, item) => sum + item.price * item.quantity, 0)
        )
      );
      if (promotionDiscount > 0) {
        discount += promotionDiscount;
        promotions.push({
          id: promotion.id,
          name: promotion.name,
          type: promotion.type,
          discount: promotionDiscount
        });
      }
    });
  return { discount: money(discount), promotions };
}

function searchProducts(data, filters = {}) {
  const query = normalizeText(filters.q);
  const tokens = query.split(/\s+/).filter(Boolean);
  return (data.products || [])
    .map((product) => {
      const haystack = normalizeText(
        [
          product.name,
          product.category,
          product.activeIngredient,
          product.laboratory,
          product.badge,
          (product.symptoms || []).join(" ")
        ].join(" ")
      );
      const exact = !query || haystack.includes(query);
      const fuzzyScore = tokens.reduce((score, token) => {
        if (haystack.includes(token)) {
          return score + 2;
        }
        return (
          score + (haystack.split(/\s+/).some((word) => word.startsWith(token.slice(0, 4))) ? 1 : 0)
        );
      }, 0);
      return { product, score: exact ? fuzzyScore + 5 : fuzzyScore };
    })
    .filter(({ product, score }) => {
      const available = Math.max(
        Number(product.stock || 0) - Number(product.reservedStock || 0),
        0
      );
      return (
        score > 0 &&
        (!filters.category || product.category === filters.category) &&
        (!filters.symptom ||
          (product.symptoms || []).map(normalizeText).includes(normalizeText(filters.symptom))) &&
        (!filters.requiresPrescription ||
          Boolean(product.requiresPrescription) === (filters.requiresPrescription === "true")) &&
        (!filters.controlled || Boolean(product.controlled) === (filters.controlled === "true")) &&
        (!filters.offer || Boolean(product.offer) === (filters.offer === "true")) &&
        (!filters.inStock || available > 0)
      );
    })
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .map(({ product }) => product);
}

function productRecommendations(data, productId, options = {}) {
  const product = getProduct(data, productId);
  if (!product) {
    return { related: [], symptomMatches: [], coBought: [], substitutes: [], alerts: [] };
  }
  const orders = data.orders || [];
  const coBoughtCounts = {};
  orders
    .filter((order) => (order.items || []).some((item) => item.id === productId))
    .forEach((order) => {
      (order.items || []).forEach((item) => {
        if (item.id !== productId) {
          coBoughtCounts[item.id] = (coBoughtCounts[item.id] || 0) + Number(item.quantity || 0);
        }
      });
    });
  const related = (data.products || [])
    .filter((item) => item.id !== product.id && item.category === product.category)
    .slice(0, 6);
  const symptomMatches = (data.products || [])
    .filter(
      (item) =>
        item.id !== product.id &&
        (item.symptoms || []).some((symptom) => (product.symptoms || []).includes(symptom))
    )
    .slice(0, 6);
  const coBought = Object.entries(coBoughtCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => getProduct(data, id))
    .filter(Boolean)
    .slice(0, 6);
  const substitutes = (data.products || [])
    .filter(
      (item) =>
        item.id !== product.id &&
        ((product.equivalents || []).includes(item.id) ||
          (item.equivalents || []).includes(product.id) ||
          (product.activeIngredient &&
            normalizeText(item.activeIngredient) === normalizeText(product.activeIngredient)))
    )
    .map((item) => ({
      ...item,
      availableStock: Math.max(Number(item.stock || 0) - Number(item.reservedStock || 0), 0),
      contraindicationOverlap: (item.contraindications || []).filter((warning) =>
        (product.contraindications || []).map(normalizeText).includes(normalizeText(warning))
      ),
      sameLaboratory: normalizeText(item.laboratory) === normalizeText(product.laboratory),
      samePresentation:
        normalizeText(item.presentation || item.dosage || "") ===
        normalizeText(product.presentation || product.dosage || "")
    }))
    .sort(
      (left, right) =>
        right.availableStock - left.availableStock ||
        Number(left.price || 0) - Number(right.price || 0)
    )
    .slice(0, 6);
  const symptomQuery = normalizeText(options.symptom);
  const bySymptom = symptomQuery
    ? (data.products || [])
        .filter((item) => (item.symptoms || []).map(normalizeText).includes(symptomQuery))
        .slice(0, 8)
    : [];
  const alerts = [];
  if (product.requiresPrescription) {
    alerts.push("Requiere receta antes de despacho.");
  }
  if (product.controlled) {
    alerts.push("Medicamento controlado: validacion farmaceutica obligatoria.");
  }
  return {
    product,
    related,
    symptomMatches: bySymptom.length ? bySymptom : symptomMatches,
    coBought,
    substitutes,
    alerts
  };
}

module.exports = {
  applyAutomaticPromotions,
  productRecommendations,
  searchProducts
};
