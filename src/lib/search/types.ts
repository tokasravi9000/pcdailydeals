/** What /api/search/suggest returns (prices in paise). */
export type Suggestion = {
  products: { id: string; name: string; path: string; imageUrl: string | null; price: number | null; category: string; icon: string | null; inStock: boolean }[];
  categories: { name: string; path: string; icon: string | null }[];
};
