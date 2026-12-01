// Narrow matrix helpers: what the camera and the sky need, nothing more.
export function identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function multiply(out, a, b) {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[c * 4 + k];
      r[c * 4 + row] = sum;
    }
  }
  out.set(r);
  return out;
}

/** Unit vectors of a first-person camera: forward, right and up from yaw/pitch. */
export function cameraBasis(yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const forward = [-sy * cp, sp, -cy * cp];
  const right = [cy, 0, -sy];
  const up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  return { forward, right, up };
}

/** A view matrix from an eye point and yaw/pitch (yaw around Y, pitch around X). */
export function viewFromEuler(out, eye, yaw, pitch) {
  const { forward: f, right: r, up: u } = cameraBasis(yaw, pitch);
  // Column-major, as WebGL wants it: the basis vectors are the matrix's columns.
  out[0] = r[0];
  out[1] = u[0];
  out[2] = -f[0];
  out[3] = 0;
  out[4] = r[1];
  out[5] = u[1];
  out[6] = -f[1];
  out[7] = 0;
  out[8] = r[2];
  out[9] = u[2];
  out[10] = -f[2];
  out[11] = 0;
  out[12] = -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]);
  out[13] = -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]);
  out[14] = f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2];
  out[15] = 1;
  return out;
}

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]