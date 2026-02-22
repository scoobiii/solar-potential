export interface PVGISResponse {
  inputs: {
    location: {
      latitude: number;
      longitude: number;
      elevation: number;
    };
    meteo_data: {
      radiation_db: string;
      meteo_db: string;
      year_min: number;
      year_max: number;
      use_horizon: boolean;
      horizon_db: string;
    };
    mounting_system: {
      fixed: {
        slope: {
          value: number;
          optimal: boolean;
        };
        azimuth: {
          value: number;
          optimal: boolean;
        };
        type: string;
      };
    };
    pv_module: {
      technology: string;
      peak_power: number;
      system_loss: number;
    };
  };
  outputs: {
    monthly: {
      fixed: {
        month: number;
        E_d: number; // Average daily energy production (kWh/d)
        E_m: number; // Average monthly energy production (kWh/mo)
        H_i_d: number; // Average daily sum of global irradiation (kWh/m2/d)
        H_i_m: number; // Average monthly sum of global irradiation (kWh/m2/mo)
        SD_m: number; // Standard deviation of monthly energy production (kWh)
      }[];
    };
    totals: {
      fixed: {
        E_d: number;
        E_m: number;
        E_y: number; // Average annual energy production (kWh/y)
        H_i_d: number;
        H_i_m: number;
        H_i_y: number; // Average annual sum of global irradiation (kWh/m2/y)
        SD_m: number;
        SD_y: number;
        l_aoi: number;
        l_spec: number;
        l_tg: number;
        l_total: number;
      };
    };
  };
}

export interface SolarCalculationResult {
  annualProduction: number;
  monthlyData: { month: string; production: number; irradiation: number }[];
  area: number;
  estimatedCapacity: number;
  co2Saved: number;
  monetarySavings: number;
}
