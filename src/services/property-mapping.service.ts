/**
 * Nueways CRM - Property-to-Agent Mapping Service
 *
 * Interacts with backend property mapping endpoints:
 * - GET /api/v1/properties/mappings (ADMIN and MANAGER)
 * - POST /api/v1/properties/mappings (ADMIN only)
 * - DELETE /api/v1/properties/mappings/:id (ADMIN only)
 */

import { api } from './api.js';
import { ApiResponse } from '../types/enquiry.types.js';
import {
  UpsertPropertyMappingPayload,
  PropertyMappingListResponse,
  PropertyMappingSingleResponse,
  ProjectOptionItem,
  UnitTypeOptionItem,
} from '../types/property-mapping.types.js';

export const DEFAULT_PROJECT_OPTIONS = [
  'RG Pleiaddes',
  'Saya South X',
  'The Core Mall',
  'Globel Business City',
  'Jain X',
  'Grandthum Cyber City',
  'TRG The Mall',
  'Rudra Place',
] as const;

export const DEFAULT_UNIT_TYPE_OPTIONS = [
  '1 BHK',
  '2 BHK',
  '2 BHK + 2 Toilet',
  '3 BHK + 2 Toilet',
  '3 BHK + 3 Toilet',
  '3 BHK + Study',
  '3 BHK + Servant',
  '4 BHK',
  '4 BHK + Study',
  'Studio Apartment',
  '5 BHK',
] as const;

export class PropertyMappingService {
  /**
   * Retrieves sanitized project options for ALL 5 authorized CRM roles.
   */
  async listProjectOptions(): Promise<ApiResponse<{ options: ProjectOptionItem[] }>> {
    return api.get<{ options: ProjectOptionItem[] }>('/properties/options');
  }

  /**
   * Creates or returns an existing persistent custom project option (ALL 5 roles).
   */
  async createProjectOption(
    propertyName: string
  ): Promise<ApiResponse<{ option: ProjectOptionItem; created: boolean }>> {
    return api.post<{ option: ProjectOptionItem; created: boolean }, { propertyName: string }>(
      '/properties/options',
      { propertyName }
    );
  }

  /**
   * Retrieves sanitized unit type options for ALL 5 authorized CRM roles.
   */
  async listUnitTypeOptions(): Promise<ApiResponse<{ options: UnitTypeOptionItem[] }>> {
    return api.get<{ options: UnitTypeOptionItem[] }>('/properties/unit-options');
  }

  /**
   * Creates or returns an existing persistent custom unit type option (ALL 5 roles).
   */
  async createUnitTypeOption(
    label: string
  ): Promise<ApiResponse<{ option: UnitTypeOptionItem; created: boolean }>> {
    return api.post<{ option: UnitTypeOptionItem; created: boolean }, { label: string }>(
      '/properties/unit-options',
      { label }
    );
  }

  /**
   * Retrieves all property-to-agent mappings.
   * Authorized for ADMIN and MANAGER roles.
   */
  async listMappings(): Promise<ApiResponse<PropertyMappingListResponse>> {
    return api.get<PropertyMappingListResponse>('/properties/mappings');
  }

  /**
   * Creates or updates a property-to-agent mapping.
   * Strictly restricted to ADMIN role.
   */
  async upsertMapping(
    payload: UpsertPropertyMappingPayload
  ): Promise<ApiResponse<PropertyMappingSingleResponse>> {
    return api.post<PropertyMappingSingleResponse, UpsertPropertyMappingPayload>(
      '/properties/mappings',
      payload
    );
  }

  /**
   * Deletes a property mapping by its ID.
   * Strictly restricted to ADMIN role.
   */
  async deleteMapping(id: string): Promise<ApiResponse<{ id: string }>> {
    return api.delete<{ id: string }>(`/properties/mappings/${id}`);
  }
}

export const propertyMappingService = new PropertyMappingService();
