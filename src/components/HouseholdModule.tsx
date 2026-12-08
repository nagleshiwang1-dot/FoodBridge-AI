import React, { useEffect, useMemo, useState } from 'react';
import { where } from 'firebase/firestore';
import {
  AlertTriangle,
  ChefHat,
  Clock,
  Plus,
  Refrigerator,
  ShoppingBasket,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  FOOD_CATEGORIES,
  HouseholdInventoryItem,
  LeftoverFoodItem,
  STORAGE_LOCATIONS,
  WASTE_CATEGORIES,
  WasteRecord,
} from '../types';
import {
  createRecord,
  listDocs,
  sendNotification,
  updateRecord,
  uploadFoodImage,
} from '../lib/firestoreService';
import { aiApi, GroceryPlanResult, RecipeSuggestion } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function HouseholdModule() {
  const { profile } = useAuth();
  const uid = profile?.uid || '';

  const [tab, setTab] = useState<'fridge' | 'leftovers' | 'recipes' | 'grocery' | 'waste'>('fridge');
  const [inventory, setInventory] = useState<HouseholdInventoryItem[]>([]);
  const [leftovers, setLeftovers] = useState<LeftoverFoodItem[]>([]);
  const [wasteRecords, setWasteRecords] = useState<WasteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fridge form
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState(FOOD_CATEGORIES[0]);
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState('kg');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [storageLoc, setStorageLoc] = useState(STORAGE_LOCATIONS[0]);
  const [storageCond, setStorageCond] = useState('Chilled 4°C');
  const [itemNotes, setItemNotes] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('1');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Leftover form
  const [leftoverName, setLeftoverName] = useState('');
  const [leftoverQty, setLeftoverQty] = useState('2');
  const [leftoverUnit, setLeftoverUnit] = useState('portions');
  const [preparedAt, setPreparedAt] = useState(new Date().toISOString().slice(0, 16));
  const [storageMethod, setStorageMethod] = useState('Airtight glass container in fridge');
  const [fridgeTemp, setFridgeTemp] = useState('4');
  const [ingredients, setIngredients] = useState('');
  const [allergens, setAllergens] = useState('');
  const [conditionCheck, setConditionCheck] =
    useState<LeftoverFoodItem['humanConditionCheck']>('UNCHECKED');
  const [leftoverNotes, setLeftoverNotes] = useState('');

  // Waste form
  const [wasteFood, setWasteFood] = useState('');
  const [wasteQtyKg, setWasteQtyKg] = useState('0.5');
  const [wasteCategory, setWasteCategory] = useState(WASTE_CATEGORIES[0]);
  const [wasteReason, setWasteReason] = useState('Expired before use');
  const [disposalMethod, setDisposalMethod] = useState('Home / Community Compost');
  const [wasteValue, setWasteValue] = useState('');
  const [wasteDate, setWasteDate] = useState(new Date().toISOString().slice(0, 10));

  // AI states
  const [recipes, setRecipes] = useState<RecipeSuggestion[]>([]);
  const [recipeNotice, setRecipeNotice] = useState<string | null>(null);
  const [groceryPlan, setGroceryPlan] = useState<GroceryPlanResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const [inv, left, waste] = await Promise.all([
        listDocs<HouseholdInventoryItem>('household_inventory', [where('ownerId', '==', uid)]),
        listDocs<LeftoverFoodItem>('leftover_food', [where('ownerId', '==', uid)]),
        listDocs<WasteRecord>('waste_records', [where('ownerId', '==', uid)]),
      ]);
      setInventory(inv);
      setLeftovers(left);
      setWasteRecords(waste);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load household records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [uid]);

  const activeInventory = useMemo(() => {
    const active = inventory.filter((i) => i.status === 'ACTIVE');
    // FIFO: sort earliest expiry date first, then purchase date
    return [...active].sort((a, b) => {
      const aDate = a.expiryDate || a.purchaseDate || '9999-12-31';
      const bDate = b.expiryDate || b.purchaseDate || '9999-12-31';
      return aDate.localeCompare(bDate);
    });
  }, [inventory]);

  const inventoryAlerts = useMemo(() => {
    const today = new Date();
    const nearExpiry: HouseholdInventoryItem[] = [];
    const lowStock: HouseholdInventoryItem[] = [];
    const forgotten: HouseholdInventoryItem[] = [];
    const nameCounts = new Map<string, number>();

    activeInventory.forEach((item) => {
      const key = item.name.trim().toLowerCase();
      nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
      if (item.expiryDate) {
        const diffDays = Math.ceil(
          (new Date(item.expiryDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (diffDays <= 3) nearExpiry.push(item);
      }
      if (typeof item.lowStockThreshold === 'number' && item.quantity <= item.lowStockThreshold) {
        lowStock.push(item);
      }
      if (item.purchaseDate) {
        const ageDays = Math.floor(
          (today.getTime() - new Date(item.purchaseDate).getTime()) / (1000 * 60 * 60 * 24)
        );
        if (ageDays >= 10) forgotten.push(item);
      }
    });

    const duplicates = Array.from(nameCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([name]) => name);

    return { nearExpiry, lowStock, forgotten, duplicates };
  }, [activeInventory]);

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !itemName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      let imageUrl: string | undefined;
      if (imageFile) {
        imageUrl = await uploadFoodImage(uid, imageFile);
      }
      const duplicateMatch = activeInventory.find(
        (i) => i.name.trim().toLowerCase() === itemName.trim().toLowerCase()
      );
      const payload: Record<string, unknown> = {
        ownerId: uid,
        name: itemName.trim().slice(0, 120),
        category: itemCategory,
        quantity: Number(itemQty) || 1,
        unit: itemUnit.trim().slice(0, 30) || 'kg',
        purchaseDate,
        storageLocation: storageLoc,
        storageConditions: storageCond.slice(0, 160),
        lowStockThreshold: Number(lowStockThreshold) || 0,
        status: 'ACTIVE',
      };
      if (expiryDate) payload.expiryDate = expiryDate;
      if (itemNotes.trim()) payload.notes = itemNotes.trim().slice(0, 500);
      if (imageUrl) payload.imageUrl = imageUrl;

      await createRecord('household_inventory', payload);

      if (expiryDate) {
        const diffDays = Math.ceil(
          (new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        );
        if (diffDays <= 3) {
          await sendNotification(
            uid,
            'Near-expiry item added',
            `${itemName.trim()} expires on ${expiryDate}. Prioritize it via FIFO or recipes.`,
            'EXPIRY'
          );
        }
      }
      if (duplicateMatch) {
        await sendNotification(
          uid,
          'Duplicate grocery item detected',
          `${itemName.trim()} is already in your ${duplicateMatch.storageLocation || 'inventory'}.`,
          'EXPIRY'
        );
      }

      setItemName('');
      setExpiryDate('');
      setItemNotes('');
      setImageFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save inventory item.');
    } finally {
      setSaving(false);
    }
  };

  const handleInventoryStatus = async (
    item: HouseholdInventoryItem,
    status: HouseholdInventoryItem['status']
  ) => {
    setError(null);
    try {
      await updateRecord('household_inventory', item.id, { status });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update inventory status.');
    }
  };

  const handleAddLeftover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !leftoverName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        name: leftoverName.trim().slice(0, 120),
        quantity: Number(leftoverQty) || 1,
        unit: leftoverUnit.trim().slice(0, 30) || 'portions',
        preparedAt,
        storageMethod: storageMethod.trim().slice(0, 100),
        refrigerationTempC: Number(fridgeTemp) || 4,
        humanConditionCheck: conditionCheck,
        status: 'STORED',
      };
      if (ingredients.trim()) payload.ingredients = ingredients.trim().slice(0, 300);
      if (allergens.trim()) payload.allergens = allergens.trim().slice(0, 200);
      if (leftoverNotes.trim()) payload.notes = leftoverNotes.trim().slice(0, 500);

      await createRecord('leftover_food', payload);
      setLeftoverName('');
      setIngredients('');
      setAllergens('');
      setLeftoverNotes('');
      setConditionCheck('UNCHECKED');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save leftover record.');
    } finally {
      setSaving(false);
    }
  };

  const handleLeftoverUpdate = async (
    item: LeftoverFoodItem,
    updates: Partial<LeftoverFoodItem>
  ) => {
    setError(null);
    try {
      await updateRecord('leftover_food', item.id, updates as Record<string, unknown>);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update leftover item.');
    }
  };

  const handleAddWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !wasteFood.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        actorType: profile?.role === 'household' ? 'household' : 'business',
        foodName: wasteFood.trim().slice(0, 120),
        quantityKg: Number(wasteQtyKg) > 0 ? Number(wasteQtyKg) : 0.5,
        category: wasteCategory,
        reason: wasteReason.trim().slice(0, 160),
        disposalMethod: disposalMethod.trim().slice(0, 80),
        recordedDate: wasteDate,
      };
      if (wasteValue.trim() && Number(wasteValue) >= 0) {
        payload.estimatedValue = Number(wasteValue);
      }
      await createRecord('waste_records', payload, false);
      setWasteFood('');
      setWasteValue('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record waste entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateRecipes = async () => {
    setAiBusy(true);
    setError(null);
    try {
      const res = await aiApi.suggestRecipes(activeInventory, leftovers);
      setRecipes(res.recipes);
      setRecipeNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI recipes.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateGroceryPlan = async () => {
    setAiBusy(true);
    setError(null);
    try {
      const res = await aiApi.planGroceries(activeInventory, wasteRecords);
      setGroceryPlan(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Smart Grocery Plan.');
    } finally {
      setAiBusy(false);
    }
  };

  const totalWasteKg = wasteRecords.reduce((acc, w) => acc + (w.quantityKg || 0), 0);
  const wasteByCategory = useMemo(() => {
    const map = new Map<string, number>();
    wasteRecords.forEach((w) => {
      map.set(w.category, (map.get(w.category) || 0) + (w.quantityKg || 0));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [wasteRecords]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#202A26]">
            Smart Family &amp; Kitchen Food Management
          </h1>
          <p className="text-sm text-[#52605A]">
            FIFO fridge tracking, leftover safety checks, AI recipes, smart grocery planning, and waste logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-stone-200 rounded-xl shadow-2xs">
          {[
            { id: 'fridge', label: 'Fridge Inventory' },
            { id: 'leftovers', label: 'Leftovers' },
            { id: 'recipes', label: 'AI Recipes' },
            { id: 'grocery', label: 'Grocery Planner' },
            { id: 'waste', label: 'Waste Tracker' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-[#123D32] text-white'
                  : 'text-[#52605A] hover:text-[#202A26]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Alerts strip when active alerts exist */}
      {(inventoryAlerts.nearExpiry.length > 0 ||
        inventoryAlerts.duplicates.length > 0 ||
        inventoryAlerts.lowStock.length > 0 ||
        inventoryAlerts.forgotten.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {inventoryAlerts.nearExpiry.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Near Expiry ({inventoryAlerts.nearExpiry.length})
              </p>
              <p className="text-xs text-amber-800 mt-1">
                Use first: {inventoryAlerts.nearExpiry.map((i) => i.name).join(', ')}
              </p>
            </div>
          )}
          {inventoryAlerts.duplicates.length > 0 && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-xs font-semibold text-[#123D32]">
                Duplicate Groceries ({inventoryAlerts.duplicates.length})
              </p>
              <p className="text-xs text-[#52605A] mt-1">
                Multiple entries: {inventoryAlerts.duplicates.join(', ')}
              </p>
            </div>
          )}
          {inventoryAlerts.lowStock.length > 0 && (
            <div className="p-4 rounded-xl bg-white border border-[#123D32]/12">
              <p className="text-xs font-semibold text-[#202A26]">
                Low Stock ({inventoryAlerts.lowStock.length})
              </p>
              <p className="text-xs text-[#52605A] mt-1">
                {inventoryAlerts.lowStock.map((i) => i.name).join(', ')}
              </p>
            </div>
          )}
          {inventoryAlerts.forgotten.length > 0 && (
            <div className="p-4 rounded-xl bg-white border border-[#123D32]/12">
              <p className="text-xs font-semibold text-[#202A26]">
                Forgotten Items ({inventoryAlerts.forgotten.length})
              </p>
              <p className="text-xs text-[#52605A] mt-1">
                In stock 10+ days: {inventoryAlerts.forgotten.map((i) => i.name).join(', ')}
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: FRIDGE INVENTORY */}
      {tab === 'fridge' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddInventory}
            className="lg:col-span-4 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <Refrigerator className="w-5 h-5 text-[#123D32]" />
              Add Inventory Item
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Ingredient / Food Name *</label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g., Fresh Spinach"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Category</label>
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
                >
                  {FOOD_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Storage Location</label>
                <select
                  value={storageLoc}
                  onChange={(e) => setStorageLoc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
                >
                  {STORAGE_LOCATIONS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Qty *</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Unit *</label>
                <input
                  type="text"
                  required
                  value={itemUnit}
                  onChange={(e) => setItemUnit(e.target.value)}
                  placeholder="kg / pcs"
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Low Alert</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Expiry / Use-By</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Storage Conditions</label>
              <input
                type="text"
                value={storageCond}
                onChange={(e) => setStorageCond(e.target.value)}
                placeholder="e.g., Sealed crisper drawer 4°C"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Food Image (optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[#52605A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Notes</label>
              <textarea
                rows={2}
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save to Fridge Inventory'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#202A26]">
                  FIFO Inventory Queue ({showHistory ? inventory.length : activeInventory.length})
                </h2>
                <p className="text-xs text-[#52605A]">Sorted earliest expiry first to prevent hidden spoilage.</p>
              </div>
              <button
                onClick={() => setShowHistory(!showHistory)}
                className="px-3 py-1.5 text-xs font-medium border border-[#123D32]/15 rounded-lg hover:bg-emerald-50/50 cursor-pointer"
              >
                {showHistory ? 'Show Active Only' : 'Show Inventory History'}
              </button>
            </div>

            {loading ? (
              <p className="text-sm text-[#52605A] py-8 text-center">Loading inventory...</p>
            ) : (showHistory ? inventory : activeInventory).length === 0 ? (
              <div className="py-12 text-center space-y-2 border border-dashed border-[#123D32]/15 rounded-xl">
                <p className="text-sm font-medium text-[#202A26]">Your smart fridge inventory is empty</p>
                <p className="text-xs text-[#52605A]">
                  Add groceries on the left to enable FIFO reminders, duplicate detection, and AI recipes.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#123D32]/12 text-xs text-[#52605A]">
                      <th className="py-2.5 pr-4 font-medium">Item</th>
                      <th className="py-2.5 pr-4 font-medium">Qty</th>
                      <th className="py-2.5 pr-4 font-medium">Location</th>
                      <th className="py-2.5 pr-4 font-medium">Expiry</th>
                      <th className="py-2.5 pr-4 font-medium">State</th>
                      <th className="py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#123D32]/10 text-sm">
                    {(showHistory ? inventory : activeInventory).map((item) => (
                      <tr key={item.id} className="hover:bg-[#F7F8F3]">
                        <td className="py-3 pr-4">
                          <p className="font-medium text-[#202A26]">{item.name}</p>
                          <p className="text-xs text-[#52605A]">
                            {item.category} &middot; {item.storageConditions || 'Standard'}
                          </p>
                        </td>
                        <td className="py-3 pr-4 tabular-nums">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#52605A]">{item.storageLocation || '—'}</td>
                        <td className="py-3 pr-4 font-mono text-xs tabular-nums">
                          {item.expiryDate || 'Not set'}
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium text-[#123D32]">{item.status}</td>
                        <td className="py-3 text-right space-x-2 whitespace-nowrap">
                          {item.status === 'ACTIVE' && (
                            <>
                              <button
                                onClick={() => handleInventoryStatus(item, 'CONSUMED')}
                                className="text-xs text-[#123D32] hover:underline cursor-pointer"
                              >
                                Consumed
                              </button>
                              <button
                                onClick={() => handleInventoryStatus(item, 'DISCARDED')}
                                className="text-xs text-red-700 hover:underline cursor-pointer"
                              >
                                Discarded
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LEFTOVER FOOD MANAGER */}
      {tab === 'leftovers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddLeftover}
            className="lg:col-span-5 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <UtensilsCrossed className="w-5 h-5 text-[#123D32]" />
              Record Cooked Leftovers
            </h2>
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Refrigeration slows bacteria but does not guarantee safety. Never assume cooked food
                is safe based solely on appearance or fridge storage—always inspect smell, time at
                room temperature, and reheating history.
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Cooked Dish Name *</label>
              <input
                type="text"
                required
                value={leftoverName}
                onChange={(e) => setLeftoverName(e.target.value)}
                placeholder="e.g., Vegetable Lentil Curry"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Quantity *</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={leftoverQty}
                  onChange={(e) => setLeftoverQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Unit</label>
                <input
                  type="text"
                  value={leftoverUnit}
                  onChange={(e) => setLeftoverUnit(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Prepared Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={preparedAt}
                  onChange={(e) => setPreparedAt(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Fridge Temp (°C)</label>
                <input
                  type="number"
                  value={fridgeTemp}
                  onChange={(e) => setFridgeTemp(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Storage Method *</label>
              <input
                type="text"
                required
                value={storageMethod}
                onChange={(e) => setStorageMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Key Ingredients</label>
                <input
                  type="text"
                  value={ingredients}
                  onChange={(e) => setIngredients(e.target.value)}
                  placeholder="Lentils, tomatoes, rice"
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Allergens</label>
                <input
                  type="text"
                  value={allergens}
                  onChange={(e) => setAllergens(e.target.value)}
                  placeholder="Dairy, nuts, gluten"
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">
                Human Condition Verification
              </label>
              <select
                value={conditionCheck}
                onChange={(e) => setConditionCheck(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
              >
                <option value="UNCHECKED">Unchecked — Needs sensory &amp; time review</option>
                <option value="CHECKED_OK">Checked OK — Cooled quickly, no off-odor, within safe window</option>
                <option value="UNCERTAIN">Uncertain — Hold from reuse/donation</option>
                <option value="SPOILED">Spoiled — Unsafe (route to disposal/recovery)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 bg-[#123D32] text-white text-sm font-medium rounded-lg hover:bg-[#195042] cursor-pointer"
            >
              {saving ? 'Saving...' : 'Log Leftover Meal'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#202A26]">
              Tracked Cooked Leftovers ({leftovers.length})
            </h2>
            {leftovers.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-xl">
                <p className="text-sm font-medium text-[#202A26]">No cooked leftovers logged yet</p>
                <p className="text-xs text-[#52605A] mt-1">
                  Log meal leftovers with preparation timestamps so you never guess how long food sat in the fridge.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {leftovers.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-[#123D32]/12 bg-[#F7F8F3] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-medium text-[#202A26]">
                        {item.name} ({item.quantity} {item.unit})
                      </p>
                      <p className="text-xs text-[#52605A]">
                        Prepared: {item.preparedAt.replace('T', ' ')} &middot; {item.storageMethod}
                        {typeof item.refrigerationTempC === 'number' ? ` (${item.refrigerationTempC}°C)` : ''}
                      </p>
                      <p className="text-xs font-medium text-amber-800">
                        Safety Check: {item.humanConditionCheck} &middot; Status: {item.status}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.humanConditionCheck === 'UNCHECKED' && (
                        <button
                          onClick={() =>
                            handleLeftoverUpdate(item, { humanConditionCheck: 'CHECKED_OK' })
                          }
                          className="px-3 py-1.5 text-xs font-medium bg-[#123D32] text-white rounded-lg cursor-pointer"
                        >
                          Confirm Checked Safe
                        </button>
                      )}
                      {item.status === 'STORED' && (
                        <>
                          <button
                            onClick={() => handleLeftoverUpdate(item, { status: 'REUSED' })}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-[#123D32]/15 rounded-lg cursor-pointer"
                          >
                            Mark Reused
                          </button>
                          <button
                            onClick={() =>
                              handleLeftoverUpdate(item, {
                                status: 'DISCARDED',
                                humanConditionCheck: 'SPOILED',
                              })
                            }
                            className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg cursor-pointer"
                          >
                            Mark Spoiled
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: AI RECIPE ASSISTANT */}
      {tab === 'recipes' && (
        <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                <ChefHat className="w-5 h-5 text-[#123D32]" />
                AI Waste-Reducing Recipe Assistant
              </h2>
              <p className="text-xs text-[#52605A] mt-1">
                Builds recipes from your active inventory and verified-safe leftovers only. Spoiled or unchecked items are excluded.
              </p>
            </div>
            <button
              onClick={handleGenerateRecipes}
              disabled={aiBusy}
              className="px-4 py-2.5 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors whitespace-nowrap cursor-pointer"
            >
              {aiBusy ? 'Generating Recipes...' : 'Suggest Recipes from My Kitchen'}
            </button>
          </div>

          {recipeNotice && (
            <p className="text-xs text-[#52605A] bg-[#F7F8F3] p-3.5 rounded-lg border border-[#123D32]/12">
              {recipeNotice}
            </p>
          )}

          {recipes.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-xl">
              <p className="text-sm font-medium text-[#202A26]">Ready when your fridge is stocked</p>
              <p className="text-xs text-[#52605A] mt-1">
                Click &ldquo;Suggest Recipes from My Kitchen&rdquo; to cook expiring ingredients before they spoil.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {recipes.map((r, idx) => (
                <div key={idx} className="p-5 rounded-xl border border-[#123D32]/12 bg-[#F7F8F3] space-y-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#202A26]">{r.name}</h3>
                    <p className="text-xs text-[#52605A] mt-0.5">
                      {r.cookingTime} &middot; {r.servings} servings
                    </p>
                  </div>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[#123D32]">Already Available:</p>
                    <p className="text-[#52605A]">{r.availableIngredients.join(', ') || 'None'}</p>
                  </div>
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-amber-800">Missing Ingredients:</p>
                    <p className="text-[#52605A]">{r.missingIngredients.join(', ') || 'None needed'}</p>
                  </div>
                  <div className="text-xs space-y-1 pt-1 border-t border-[#123D32]/12">
                    <p className="font-semibold text-[#202A26]">Steps:</p>
                    <ol className="list-decimal list-inside space-y-1 text-[#52605A]">
                      {r.instructions.map((step, sIdx) => (
                        <li key={sIdx}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SMART GROCERY PLANNER */}
      {tab === 'grocery' && (
        <div className="bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
                <ShoppingBasket className="w-5 h-5 text-[#123D32]" />
                AI Smart Grocery Planner
              </h2>
              <p className="text-xs text-[#52605A] mt-1">
                Analyzes current stock and past waste logs to eliminate duplicate purchases and right-size quantities.
              </p>
            </div>
            <button
              onClick={handleGenerateGroceryPlan}
              disabled={aiBusy}
              className="px-4 py-2.5 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors whitespace-nowrap cursor-pointer"
            >
              {aiBusy ? 'Analyzing Inventory...' : 'Build Smart Shopping Plan'}
            </button>
          </div>

          {!groceryPlan ? (
            <div className="py-12 text-center border border-dashed border-[#123D32]/15 rounded-xl">
              <p className="text-sm font-medium text-[#202A26]">No grocery plan generated yet</p>
              <p className="text-xs text-[#52605A] mt-1">
                Click &ldquo;Build Smart Shopping Plan&rdquo; to audit duplicates and expiring stock.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-3">
                <h3 className="font-display text-sm font-semibold text-[#202A26]">Duplicate Warnings</h3>
                {groceryPlan.duplicateWarnings.length === 0 ? (
                  <p className="text-xs text-[#52605A]">No duplicates detected.</p>
                ) : (
                  <ul className="list-disc list-inside text-xs text-amber-900 space-y-1">
                    {groceryPlan.duplicateWarnings.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
                <h3 className="font-display text-sm font-semibold text-[#202A26] pt-3 border-t border-[#123D32]/12">
                  Use Soon
                </h3>
                <ul className="list-disc list-inside text-xs text-[#52605A] space-y-1">
                  {groceryPlan.useSoonIngredients.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-2 p-5 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-[#202A26]">
                    Recommended Shopping List
                  </h3>
                </div>
                <p className="text-xs text-[#52605A]">{groceryPlan.planningAdvice}</p>
                <div className="divide-y divide-[#123D32]/10">
                  {groceryPlan.recommendedShoppingList.map((row, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-[#202A26]">{row.item}</p>
                        <p className="text-xs text-[#52605A]">{row.reason}</p>
                      </div>
                      <span className="font-mono text-xs font-medium text-[#123D32] shrink-0">
                        {row.suggestedQty}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FAMILY WASTE TRACKER */}
      {tab === 'waste' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddWaste}
            className="lg:col-span-4 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-semibold text-[#202A26] flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-[#123D32]" />
              Record Discarded Food
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Food Name *</label>
              <input
                type="text"
                required
                value={wasteFood}
                onChange={(e) => setWasteFood(e.target.value)}
                placeholder="e.g., Wilted Lettuce"
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Weight (kg) *</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={wasteQtyKg}
                  onChange={(e) => setWasteQtyKg(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={wasteDate}
                  onChange={(e) => setWasteDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Waste Category</label>
              <select
                value={wasteCategory}
                onChange={(e) => setWasteCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg bg-white"
              >
                {WASTE_CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#202A26] mb-1">Reason for Disposal *</label>
              <input
                type="text"
                required
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Disposal Method</label>
                <input
                  type="text"
                  required
                  value={disposalMethod}
                  onChange={(e) => setDisposalMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#202A26] mb-1">Est. Value ($)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={wasteValue}
                  onChange={(e) => setWasteValue(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-[#123D32]/15 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 bg-[#16866A] text-white text-sm font-semibold rounded-xl hover:bg-[#126D56] transition-colors cursor-pointer"
            >
              {saving ? 'Logging...' : 'Log Waste Record'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#123D32]/12 rounded-xl p-6 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-[#123D32]/12 pb-5">
              <div>
                <p className="text-xs text-[#52605A]">Total Logged Waste</p>
                <p className="font-display text-2xl font-semibold tabular-nums text-[#202A26]">
                  {totalWasteKg.toFixed(1)} kg
                </p>
              </div>
              <div>
                <p className="text-xs text-[#52605A]">Recorded Entries</p>
                <p className="font-display text-2xl font-semibold tabular-nums text-[#202A26]">
                  {wasteRecords.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#52605A]">Top Category</p>
                <p className="font-display text-base font-semibold text-[#202A26] truncate">
                  {wasteByCategory[0]?.[0] || 'No data yet'}
                </p>
              </div>
            </div>

            {wasteRecords.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[#123D32]/15 rounded-xl">
                <p className="text-sm font-medium text-[#202A26]">Zero discarded food logged</p>
                <p className="text-xs text-[#52605A] mt-1">
                  Real trends appear here once you record discarded items.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {wasteRecords.map((w) => (
                  <div
                    key={w.id}
                    className="p-4 rounded-xl bg-[#F7F8F3] border border-[#123D32]/12 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#202A26]">{w.foodName}</p>
                      <p className="text-xs text-[#52605A]">
                        {w.category} &middot; {w.reason} &middot; {w.disposalMethod}
                      </p>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums">
                      <p className="font-semibold text-[#202A26]">{w.quantityKg} kg</p>
                      <p className="text-[#52605A]">{w.recordedDate}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
