import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AdminService } from './admin.service';
import { ApiService } from './api.service';
import { RegisterDto } from './dtos';
import { LEGAL_VERSION, LegalAcceptanceDto, acceptedLegalVersion } from './legal';

const consent = { adultDeclaration: true, termsAccepted: true, privacyAccepted: true, locationConsent: true, legalVersion: LEGAL_VERSION };
const service = (Type: any, query: jest.Mock) => new Type({ query, transaction: async (fn: Function) => fn({ query }) } as never);

describe('Consentimientos legales', () => {
  const person = { firstName: 'Ana', lastName: 'Prueba', email: 'ana@example.com', phone: '70000000', password: 'segura123' };
  it('acepta el registro completo y el de la app 1.10.1, que no envía consentimientos', async () => {
    expect(await validate(plainToInstance(RegisterDto, { ...person, ...consent }))).toHaveLength(0);
    expect(await validate(plainToInstance(RegisterDto, person))).toHaveLength(0);
    expect(acceptedLegalVersion(consent)).toBe(LEGAL_VERSION);
    expect(acceptedLegalVersion({})).toBeNull();
  });
  it.each(['adultDeclaration', 'termsAccepted', 'privacyAccepted', 'locationConsent'])('rechaza %s falso o ausente', async field => {
    expect((await validate(plainToInstance(RegisterDto, { ...person, ...consent, [field]: false }))).length).toBeGreaterThan(0);
    expect((await validate(plainToInstance(LegalAcceptanceDto, { ...consent, [field]: undefined }))).length).toBeGreaterThan(0);
    expect(() => acceptedLegalVersion({ ...consent, [field]: undefined })).toThrow('Completa todas');
  });
  it('no registra la aceptación de un texto que ya no es el vigente', () => {
    expect(() => acceptedLegalVersion({ ...consent, legalVersion: '2020-01-01' })).toThrow('Actualiza la aplicación');
    expect(() => acceptedLegalVersion({ ...consent, legalVersion: undefined })).toThrow('Actualiza la aplicación');
  });
});

describe('Pasajeros verificados', () => {
  const booking = { tripId: 'trip', seats: 1, meetingLat: 1, meetingLng: 1, passengerOriginLat: 1, passengerOriginLng: 1,
    passengerDestinationLat: 2, passengerDestinationLng: 2, passengerRoute: [[1, 1], [2, 2]] };
  it.each([false, null, undefined])('impide solicitar sin identidad y foto aprobadas: %s', async passengerReady => {
    const query = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ driverId: 'driver', availableSeats: 3 }])
      .mockResolvedValueOnce([{ womenOnly: false, passengerReady }]);
    await expect(service(ApiService, query).createBooking('passenger', booking)).rejects.toThrow('carnet, selfie y foto');
    expect(query.mock.calls.some(call => call[0].includes('INSERT INTO bookings'))).toBe(false);
  });
  it('impide aceptar una solicitud antigua de un pasajero sin verificar', async () => {
    const query = jest.fn().mockResolvedValueOnce([{ driverId: 'driver', passengerId: 'passenger', tripId: 'trip', status: 'PENDING', seats: 1 }])
      .mockResolvedValueOnce([{ womenOnly: false, passengerReady: false }]);
    await expect(service(ApiService, query).bookingAction('driver', 'booking', 'accept')).rejects.toThrow('todavía no tiene');
    expect(query).toHaveBeenCalledTimes(2);
  });
});

describe('Confirmación del dato Hombre/Mujer', () => {
  it('requiere carnet y selfie aprobados', async () => {
    const query = jest.fn().mockResolvedValueOnce([{ id: 'user', gender: 'FEMALE', identityVerified: false }]);
    await expect(service(AdminService, query).confirmUserGender('admin', 'user', 'FEMALE')).rejects.toThrow('Primero aprueba');
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('no permite confirmarse a sí misma', async () => {
    const query = jest.fn();
    await expect(service(AdminService, query).confirmUserGender('admin', 'admin', 'FEMALE')).rejects.toThrow('Otra cuenta');
    expect(query).not.toHaveBeenCalled();
  });
});
