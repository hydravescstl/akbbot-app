use wasm_bindgen::prelude::*;

// Initial steady-state kernel. Replace with the 3D grid solver behind this API.
#[wasm_bindgen]
pub fn solve_thermal(ambient: f32, rise: f32, factors: &[f32]) -> Vec<f32> {
    factors.iter().map(|factor| ambient + rise * factor).collect()
}

