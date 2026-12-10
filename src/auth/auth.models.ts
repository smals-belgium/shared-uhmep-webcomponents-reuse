export const Discipline = {
  Physician: 'PHYSICIAN',
  Pharmacist: 'PHARMACIST',
  Dentist: 'DENTIST',
  Nurse: 'NURSE',
  Midwife: 'MIDWIFE',
  Physiotherapist: 'PHYSIOTHERAPIST',
  Patient: 'PATIENT',
} as const;
export type Discipline = (typeof Discipline)[keyof typeof Discipline];

export const OIDC = {
  Otdpharmacy: 'otdpharmacy',
  Officedoctors: 'officedoctors',
  Groupofdoctors: 'groupofdoctors',
  Guardpost: 'guardpost',
  Medicalhouse: 'medicalhouse',
  Hospital: 'hospital',
  Reeducation: 'reeducation',
  Groupofnurses: 'groupofnurses',
  Homecareservices: 'homecareservices',
} as const;
export type OIDC = (typeof OIDC)[keyof typeof OIDC];

export const Role = {
  Patient: 'patient',
  Prescriber: 'prescriber',
  Caregiver: 'caregiver',
  Pharmacist: 'pharmacist',
  Dentist: 'dentist',
  Midwife: 'midwife',
  Organization: 'organization',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

type LowercaseEnumKeys<T> = {
  [K in keyof T as K extends string ? Lowercase<K> : never]: T[K];
};

type LowercaseDisciplineKeys = keyof LowercaseEnumKeys<typeof Discipline>;

type Professional = {
  [key in LowercaseDisciplineKeys]?: {
    recognised: boolean;
    nihii11: string;
  };
};

interface Personal {
  lastName: string;
  firstName: string;
  ssin: string;
}

type LowercaseOIDCKeys = keyof LowercaseEnumKeys<typeof OIDC>;

type Organization = {
  [K in LowercaseOIDCKeys]?: {
    nihii: string;
    name?: string;
  };
};

interface Organizations {
  organizations?: Organization[];
}

export type UserProfile = Personal & Professional & Organizations;

export interface IdToken {
  userProfile: UserProfile;
}

export interface ResourceAccess {
  [clientId: string]: {
    roles?: string[];
  };
}

export interface AccessToken {
  resource_access: ResourceAccess;
  iss: string;
}
