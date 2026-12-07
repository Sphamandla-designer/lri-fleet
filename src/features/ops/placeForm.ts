export interface PlaceForm {
  name: string;
  street: string;
  suburb: string;
  city: string;
  province: string;
  postalCode: string;
}

export const emptyPlace = (): PlaceForm => ({ name: '', street: '', suburb: '', city: '', province: '', postalCode: '' });

export const toPlaceForm = (p: { name: string; street?: string; suburb?: string; city: string; province: string; postalCode?: string }): PlaceForm => ({
  name: p.name,
  street: p.street ?? '',
  suburb: p.suburb ?? '',
  city: p.city,
  province: p.province,
  postalCode: p.postalCode ?? '',
});

