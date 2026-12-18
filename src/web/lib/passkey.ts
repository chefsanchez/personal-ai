import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser';
import { api, ApiFailure } from './api';

export function passkeysSupported(): boolean {
  return browserSupportsWebAuthn();
}

function friendly(error: unknown): Error {
  if (error instanceof ApiFailure) return error;
  if (error instanceof WebAuthnError) {
    if (error.code === 'ERROR_CEREMONY_ABORTED') return new Error('Abgebrochen');
    if (error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return new Error('Dieses Gerät ist schon eingetragen');
  }
  if (error instanceof Error && error.name === 'NotAllowedError') return new Error('Abgebrochen oder Zeit abgelaufen');
  return new Error('Passkey hat nicht geklappt. Bitte erneut versuchen.');
}

/** Konto anlegen: erster Betreiber mit Einrichtungs-Code oder neue Person mit Einladung. */
export async function registerPasskey(input: { name: string; setupToken?: string; invite?: string }): Promise<void> {
  try {
    const optionsJSON = await api<Parameters<typeof startRegistration>[0]['optionsJSON']>('/auth/register/options', { body: input });
    const response = await startRegistration({ optionsJSON });
    await api('/auth/register/verify', { body: { response } });
  } catch (error) {
    throw friendly(error);
  }
}

export async function loginWithPasskey(): Promise<void> {
  try {
    const optionsJSON = await api<Parameters<typeof startAuthentication>[0]['optionsJSON']>('/auth/login/options', { body: {} });
    const response = await startAuthentication({ optionsJSON });
    await api('/auth/login/verify', { body: { response } });
  } catch (error) {
    throw friendly(error);
  }
}

/** Weiteres Gerät für die angemeldete Person hinzufügen. */
export async function addPasskey(): Promise<void> {
  try {
    const optionsJSON = await api<Parameters<typeof startRegistration>[0]['optionsJSON']>('/auth/passkeys/options', { body: {} });
    const response = await startRegistration({ optionsJSON });
    await api('/auth/passkeys/verify', { body: { response } });
  } catch (error) {
    throw friendly(error);
  }
}
