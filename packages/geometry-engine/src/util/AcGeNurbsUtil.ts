/**
 * NURBS utility functions for spline calculations
 */

type KnotParameterizationType = 'Uniform' | 'Chord' | 'SqrtChord'

/**
 * Generate uniform knot vector
 */
export function acgeGenerateUniformKnots(
  degree: number,
  numControlPoints: number
): number[] {
  const knots: number[] = []
  const n = numControlPoints - 1
  const p = degree

  // First p+1 knots are 0
  for (let i = 0; i <= p; i++) {
    knots.push(0)
  }

  // Middle knots are uniform
  for (let i = 1; i <= n - p; i++) {
    knots.push(i)
  }

  // Last p+1 knots are n-p+1
  for (let i = 0; i <= p; i++) {
    knots.push(n - p + 1)
  }

  return knots
}

/**
 * Generate chord-length parameterized knots
 */
export function acgeGenerateChordKnots(
  degree: number,
  points: number[][]
): number[] {
  const n = points.length - 1
  const p = degree

  // Calculate chord lengths
  const chordLengths: number[] = [0]
  let totalLength = 0

  for (let i = 1; i <= n; i++) {
    const dx = points[i][0] - points[i - 1][0]
    const dy = points[i][1] - points[i - 1][1]
    const dz = points[i][2] - points[i - 1][2]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    totalLength += length
    chordLengths.push(totalLength)
  }

  // Generate knots based on chord lengths
  const knots: number[] = []

  // First p+1 knots are 0
  for (let i = 0; i <= p; i++) {
    knots.push(0)
  }

  // Middle knots based on chord lengths
  for (let i = 1; i <= n - p; i++) {
    const t = chordLengths[i] / totalLength
    knots.push(t * (n - p + 1))
  }

  // Last p+1 knots are n-p+1
  for (let i = 0; i <= p; i++) {
    knots.push(n - p + 1)
  }

  return knots
}

/**
 * Compute parameter values for fit points
 */
export function acgeComputeParameterValues(
  points: number[][],
  parameterization: KnotParameterizationType = 'Uniform'
): number[] {
  const count = points.length
  if (count === 0) {
    return []
  }
  if (count === 1) {
    return [0]
  }

  const m = count - 1
  if (parameterization === 'Uniform') {
    return new Array(count).fill(0).map((_, i) => i / m)
  }

  const params: number[] = [0]
  let total = 0
  for (let i = 1; i <= m; i++) {
    const dx = points[i][0] - points[i - 1][0]
    const dy = points[i][1] - points[i - 1][1]
    const dz = points[i][2] - points[i - 1][2]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const segment =
      parameterization === 'SqrtChord' ? Math.sqrt(length) : length
    total += segment
    params.push(total)
  }

  if (total < 1e-12) {
    return new Array(count).fill(0).map((_, i) => i / m)
  }

  return params.map(value => value / total)
}

/**
 * Generate a clamped knot vector using averaging method
 */
export function acgeGenerateAveragedKnots(
  degree: number,
  parameters: number[]
): number[] {
  const n = parameters.length - 1
  const p = degree
  const m = n + p + 1

  const knots = new Array(m + 1).fill(0)
  const endValue = parameters[parameters.length - 1]

  for (let i = m - p; i <= m; i++) {
    knots[i] = endValue
  }

  for (let j = 1; j <= n - p; j++) {
    let sum = 0
    for (let i = j; i < j + p; i++) {
      sum += parameters[i]
    }
    knots[j + p] = sum / p
  }

  return knots
}

/**
 * Generate sqrt-chord parameterized knots
 */
export function acgeGenerateSqrtChordKnots(
  degree: number,
  points: number[][]
): number[] {
  const n = points.length - 1
  const p = degree

  // Calculate sqrt chord lengths
  const sqrtChordLengths: number[] = [0]
  let totalSqrtLength = 0

  for (let i = 1; i <= n; i++) {
    const dx = points[i][0] - points[i - 1][0]
    const dy = points[i][1] - points[i - 1][1]
    const dz = points[i][2] - points[i - 1][2]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const sqrtLength = Math.sqrt(length)
    totalSqrtLength += sqrtLength
    sqrtChordLengths.push(totalSqrtLength)
  }

  // Generate knots based on sqrt chord lengths
  const knots: number[] = []

  // First p+1 knots are 0
  for (let i = 0; i <= p; i++) {
    knots.push(0)
  }

  // Middle knots based on sqrt chord lengths
  for (let i = 1; i <= n - p; i++) {
    const t = sqrtChordLengths[i] / totalSqrtLength
    knots.push(t * (n - p + 1))
  }

  // Last p+1 knots are n-p+1
  for (let i = 0; i <= p; i++) {
    knots.push(n - p + 1)
  }

  return knots
}

interface SparseRowEntry {
  col: number
  value: number
}

/**
 * Returns the value of the entry in `row` for `col`, or `0` when absent.
 *
 * Rows are short (bounded by the system bandwidth), so a linear scan is
 * cheaper than binary search.
 */
function findRowEntry(row: SparseRowEntry[], col: number): number {
  for (const entry of row) {
    if (entry.col === col) {
      return entry.value
    }
  }
  return 0
}

/**
 * Returns the index of the entry in `row` for `col`, or `-1` when absent.
 */
function findRowEntryIndex(row: SparseRowEntry[], col: number): number {
  for (let i = 0; i < row.length; i++) {
    if (row[i].col === col) {
      return i
    }
  }
  return -1
}

/**
 * Solves one banded linear system with multiple right-hand sides.
 *
 * Gaussian elimination with partial pivoting over the sparse rows. Only rows
 * whose band window contains column `k` carry a `k` entry, so both the pivot
 * search and the elimination step touch at most `band + 1` non-empty rows per
 * column — the full-row loops below degrade to O(n² · band) instead of the
 * dense solver's O(n³). A single factorization serves every RHS, so the X/Y/Z
 * coordinate systems share one elimination pass.
 *
 * Note the pivot search scans every remaining row rather than a window of
 * `band`: row swaps displace band rows downward, so a column's live entries
 * can end up arbitrarily far below the diagonal.
 *
 * @param rows - Sparse matrix rows; every non-zero entry must satisfy
 *   `|col - rowIndex| <= band` before pivoting.
 * @param rhsList - One right-hand-side vector per output solution.
 * @returns One solution vector per RHS.
 * @throws {Error} When a pivot falls below `1e-12` (singular).
 */
function solveBandedLinearSystem(
  rows: SparseRowEntry[][],
  rhsList: number[][]
): number[][] {
  const n = rows.length
  const a = rows.map(row => row.map(entry => ({ col: entry.col, value: entry.value })))
  const bList = rhsList.map(rhs => rhs.slice())

  for (let k = 0; k < n; k++) {
    // Partial pivot over all remaining rows that carry a `k` entry.
    let pivotRow = -1
    let pivotAbs = 1e-12
    for (let i = k; i < n; i++) {
      const abs = Math.abs(findRowEntry(a[i], k))
      if (abs > pivotAbs) {
        pivotAbs = abs
        pivotRow = i
      }
    }

    if (pivotRow < 0) {
      throw new Error('Interpolation matrix is singular.')
    }

    if (pivotRow !== k) {
      const tmpRow = a[k]
      a[k] = a[pivotRow]
      a[pivotRow] = tmpRow
      for (const b of bList) {
        const tmpValue = b[k]
        b[k] = b[pivotRow]
        b[pivotRow] = tmpValue
      }
    }

    const pivotValue = findRowEntry(a[k], k)
    for (let i = k + 1; i < n; i++) {
      const entryIndex = findRowEntryIndex(a[i], k)
      if (entryIndex < 0) {
        continue
      }
      const factor = a[i][entryIndex].value / pivotValue
      if (Math.abs(factor) < 1e-14) {
        continue
      }
      for (const entry of a[i]) {
        if (entry.col > k) {
          entry.value -= factor * findRowEntry(a[k], entry.col)
        }
      }
      // Fill-in: the dense elimination subtracts the scaled pivot row from
      // every column, so row `i` gains entries wherever the pivot row has a
      // non-zero beyond the diagonal and row `i` has none. Missing these
      // entries drops columns from later pivots and can make a well-posed
      // system look singular.
      for (const pivotEntry of a[k]) {
        if (pivotEntry.col <= k || pivotEntry.value === 0) {
          continue
        }
        if (findRowEntryIndex(a[i], pivotEntry.col) < 0) {
          a[i].push({
            col: pivotEntry.col,
            value: -factor * pivotEntry.value
          })
        }
      }
      a[i][entryIndex].value = 0
      for (const b of bList) {
        b[i] -= factor * b[k]
      }
    }
  }

  const solutions = bList.map(() => new Array<number>(n).fill(0))
  for (let i = n - 1; i >= 0; i--) {
    const diagonal = findRowEntry(a[i], i)
    for (let s = 0; s < bList.length; s++) {
      let sum = bList[s][i]
      for (const entry of a[i]) {
        if (entry.col > i) {
          sum -= entry.value * solutions[s][entry.col]
        }
      }
      solutions[s][i] = sum / diagonal
    }
  }

  return solutions
}

/**
 * Finds the knot span index such that `knots[span] <= u < knots[span + 1]`.
 *
 * @param u - Parameter value inside the valid knot domain.
 * @param degree - Curve degree.
 * @param knots - Clamped knot vector.
 * @returns The span index in `[degree, knots.length - degree - 2]`.
 */
function findKnotSpan(u: number, degree: number, knots: number[]): number {
  const lastIndex = knots.length - degree - 2
  if (u >= knots[lastIndex + 1]) {
    return lastIndex
  }
  let lo = degree
  let hi = knots.length - degree - 2
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (u < knots[mid]) {
      hi = mid - 1
    } else if (u >= knots[mid + 1]) {
      lo = mid + 1
    } else {
      return mid
    }
  }
  return degree
}

/**
 * Interpolate a NURBS curve from fit points with optional end tangents
 *
 * With `naturalEnds` the curve is a C2 cubic with a knot at the parameter of
 * every fit point, and an end without a tangent has a zero second derivative.
 * Two fit points are enough for it.
 */
export function acgeInterpolateNurbsCurve(
  fitPoints: number[][],
  degree: number,
  parameterization: KnotParameterizationType = 'Uniform',
  startTangent?: number[],
  endTangent?: number[],
  naturalEnds = false
): { controlPoints: number[][]; knots: number[]; weights: number[] } {
  if (fitPoints.length === 0) {
    return { controlPoints: [], knots: [], weights: [] }
  }

  if (naturalEnds && degree !== 3) {
    throw new Error('Natural ends are supported for cubic curves only.')
  }

  const safePoints = fitPoints.map(point => [point[0], point[1], point[2] ?? 0])

  // Tangents are interpreted as first derivatives in the parameter domain.
  const hasStartTangent = !!startTangent
  const hasEndTangent = !!endTangent
  const endRowCount = naturalEnds
    ? 2
    : (hasStartTangent ? 1 : 0) + (hasEndTangent ? 1 : 0)

  const m = safePoints.length - 1
  const n = m + endRowCount

  if (n < degree) {
    throw new Error('Not enough points to interpolate a curve of this degree.')
  }

  const params = acgeComputeParameterValues(safePoints, parameterization)
  const extendedParams = params.slice()
  if (hasStartTangent) {
    extendedParams.unshift(params[0])
  }
  if (hasEndTangent) {
    extendedParams.push(params[params.length - 1])
  }

  const knots = naturalEnds
    ? [0, 0, 0, ...params, 1, 1, 1]
    : acgeGenerateAveragedKnots(degree, extendedParams)
  const size = n + 1

  // The collocation matrix is banded (B-spline support is local). Rows are
  // ordered so every non-zero entry stays within `degree + 1` of the diagonal:
  // start tangent first (columns 0/1), then the interpolation rows in
  // parameter order, then the end tangent (columns n-1/n). A natural end takes
  // the place of a missing tangent and uses one more column.
  const rows: SparseRowEntry[][] = []
  const rhsX: number[] = []
  const rhsY: number[] = []
  const rhsZ: number[] = []

  if (hasStartTangent) {
    const denom = knots[degree + 1] - knots[0]
    const coeff = denom !== 0 ? degree / denom : 0
    rows.push([
      { col: 0, value: -coeff },
      { col: 1, value: coeff }
    ])
    rhsX.push(startTangent?.[0] ?? 0)
    rhsY.push(startTangent?.[1] ?? 0)
    rhsZ.push(startTangent?.[2] ?? 0)
  } else if (naturalEnds) {
    // Scaled like the other rows, so that short segments at the end do not make
    // the system look singular.
    const d0 = knots[4] - knots[1]
    const d1 = knots[5] - knots[2]
    const sum = d0 + d1 || 1
    rows.push([
      { col: 0, value: d1 / sum },
      { col: 1, value: -(d0 + d1) / sum },
      { col: 2, value: d0 / sum }
    ])
    rhsX.push(0)
    rhsY.push(0)
    rhsZ.push(0)
  }

  rows.push([{ col: 0, value: 1 }])
  rhsX.push(safePoints[0][0])
  rhsY.push(safePoints[0][1])
  rhsZ.push(safePoints[0][2])

  for (let i = 1; i <= m - 1; i++) {
    const u = params[i]
    const row: SparseRowEntry[] = []
    const span = findKnotSpan(u, degree, knots)
    const first = Math.max(0, span - degree)
    const last = Math.min(n, span)
    for (let j = first; j <= last; j++) {
      const value = acgeBasisFunction(j, degree, u, knots)
      if (value !== 0) {
        row.push({ col: j, value })
      }
    }
    rows.push(row)
    rhsX.push(safePoints[i][0])
    rhsY.push(safePoints[i][1])
    rhsZ.push(safePoints[i][2])
  }

  rows.push([{ col: n, value: 1 }])
  rhsX.push(safePoints[m][0])
  rhsY.push(safePoints[m][1])
  rhsZ.push(safePoints[m][2])

  if (hasEndTangent) {
    const denom = knots[n + degree + 1] - knots[n]
    const coeff = denom !== 0 ? degree / denom : 0
    rows.push([
      { col: n - 1, value: -coeff },
      { col: n, value: coeff }
    ])
    rhsX.push(endTangent?.[0] ?? 0)
    rhsY.push(endTangent?.[1] ?? 0)
    rhsZ.push(endTangent?.[2] ?? 0)
  } else if (naturalEnds) {
    const d0 = knots[n + 3] - knots[n]
    const d1 = knots[n + 2] - knots[n - 1]
    const sum = d0 + d1 || 1
    rows.push([
      { col: n - 2, value: d0 / sum },
      { col: n - 1, value: -(d0 + d1) / sum },
      { col: n, value: d1 / sum }
    ])
    rhsX.push(0)
    rhsY.push(0)
    rhsZ.push(0)
  }

  const [solutionX, solutionY, solutionZ] = solveBandedLinearSystem(rows, [
    rhsX,
    rhsY,
    rhsZ
  ])

  const controlPoints = new Array(size)
  for (let i = 0; i < size; i++) {
    controlPoints[i] = [solutionX[i], solutionY[i], solutionZ[i]]
  }

  const weights = new Array(size).fill(1.0)

  return { controlPoints, knots, weights }
}

/**
 * Calculate basis function value for NURBS
 *
 * Public helper kept for callers that need one basis value at a time. Inside
 * loops use the span-local evaluator instead: this routine evaluates the
 * degree-`k` basis directly by the definition and is exponential in `k`.
 */
export function acgeBasisFunction(
  i: number,
  k: number,
  u: number,
  knots: number[]
): number {
  if (k === 0) {
    return u >= knots[i] && u < knots[i + 1] ? 1.0 : 0.0
  }

  const d1 = knots[i + k] - knots[i]
  const d2 = knots[i + k + 1] - knots[i + 1]

  const c1 = d1 > 1e-10 ? (u - knots[i]) / d1 : 0.0
  const c2 = d2 > 1e-10 ? (knots[i + k + 1] - u) / d2 : 0.0

  return (
    c1 * acgeBasisFunction(i, k - 1, u, knots) +
    c2 * acgeBasisFunction(i + 1, k - 1, u, knots)
  )
}

/**
 * Reusable buffers for span-local basis evaluation.
 *
 * The evaluators are synchronous and never re-enter, so a module-level scratch
 * area keeps hot loops (tessellation, length integration) allocation free.
 * Indices in use: 0-2 point evaluation, 3-7 the derivative triangle, 8-10 the
 * derivative rows handed to {@link evaluateSpanBasisDerivatives}.
 */
const basisScratch: Float64Array[] = []

function scratchBuffer(index: number, size: number): Float64Array {
  let buffer = basisScratch[index]
  if (!buffer || buffer.length < size) {
    buffer = new Float64Array(size)
    basisScratch[index] = buffer
  }
  return buffer
}

/**
 * Fills `out[0..degree]` with the non-zero basis values
 * `N_{span - degree, degree}(u) .. N_{span, degree}(u)`.
 *
 * NURBS Book, algorithm A2.2. Only `degree + 1` values exist for any `u`, which
 * is what makes this `O(degree^2)` instead of evaluating every basis function.
 */
function evaluateSpanBasis(
  span: number,
  u: number,
  degree: number,
  knots: number[],
  out: Float64Array
): Float64Array {
  out[0] = 1
  const left = scratchBuffer(1, degree + 1)
  const right = scratchBuffer(2, degree + 1)
  for (let j = 1; j <= degree; j++) {
    left[j] = u - knots[span + 1 - j]
    right[j] = knots[span + j] - u
    let saved = 0
    for (let r = 0; r < j; r++) {
      const denom = right[r + 1] + left[j - r]
      const temp = denom > 1e-10 ? out[r] / denom : 0
      out[r] = saved + right[r + 1] * temp
      saved = left[j - r] * temp
    }
    out[j] = saved
  }
  return out
}

/**
 * Fills `ders[k][j]` with the `k`-th derivative (0..order) of
 * `N_{span - degree + j, degree}(u)`.
 *
 * NURBS Book, algorithm A2.3. Only derivatives of the `degree + 1` non-zero
 * basis functions are computed, so the cost is `O(degree^2 * order)`.
 */
function evaluateSpanBasisDerivatives(
  span: number,
  u: number,
  degree: number,
  order: number,
  knots: number[],
  ders: Float64Array[]
): void {
  const p = degree
  const width = p + 1
  const ndu = scratchBuffer(3, width * width)
  const left = scratchBuffer(4, width)
  const right = scratchBuffer(5, width)
  const coeffA = [scratchBuffer(6, width), scratchBuffer(7, width)]
  ndu[0] = 1
  for (let j = 1; j <= p; j++) {
    left[j] = u - knots[span + 1 - j]
    right[j] = knots[span + j] - u
    let saved = 0
    for (let r = 0; r < j; r++) {
      const denom = right[r + 1] + left[j - r]
      ndu[j * width + r] = denom
      const temp = denom > 1e-10 ? ndu[r * width + j - 1] / denom : 0
      ndu[r * width + j] = saved + right[r + 1] * temp
      saved = left[j - r] * temp
    }
    ndu[j * width + j] = saved
  }
  for (let j = 0; j <= p; j++) ders[0][j] = ndu[j * width + p]

  let rowA = 0
  for (let r = 0; r <= p; r++) {
    let s1 = 0
    let s2 = 1
    coeffA[0][0] = 1
    for (let k = 1; k <= order; k++) {
      let d = 0
      const rk = r - k
      const pk = p - k
      if (r >= k) {
        const denom = ndu[(pk + 1) * width + rk]
        coeffA[s2][0] = denom > 1e-10 ? coeffA[s1][0] / denom : 0
        d = coeffA[s2][0] * ndu[rk * width + pk]
      }
      const j1 = rk >= -1 ? 1 : -rk
      const j2 = r - 1 <= pk ? k - 1 : p - r
      for (let j = j1; j <= j2; j++) {
        const denom = ndu[(pk + 1) * width + rk + j]
        coeffA[s2][j] =
          denom > 1e-10 ? (coeffA[s1][j] - coeffA[s1][j - 1]) / denom : 0
        d += coeffA[s2][j] * ndu[(rk + j) * width + pk]
      }
      if (r <= pk) {
        const denom = ndu[(pk + 1) * width + r]
        coeffA[s2][k] = denom > 1e-10 ? -coeffA[s1][k - 1] / denom : 0
        d += coeffA[s2][k] * ndu[r * width + pk]
      }
      ders[k][r] = d
      rowA = s1
      s1 = s2
      s2 = rowA
    }
  }
  let factor = p
  for (let k = 1; k <= order; k++) {
    for (let j = 0; j <= p; j++) ders[k][j] *= factor
    factor *= p - k
  }
}

/**
 * Calculate point on NURBS curve
 */
export function acgeEvaluateNurbsPoint(
  u: number,
  degree: number,
  knots: number[],
  controlPoints: number[][],
  weights: number[]
): number[] {
  const n = controlPoints.length - 1
  const p = degree

  // Degenerate input: a curve needs at least one control point, and one fewer
  // than `degree + 1` cannot span a basis. Return an end point rather than
  // indexing outside the control point array below.
  if (n < 0) return [0, 0, 0]
  if (n < p) return [...controlPoints[n]]

  // Clamp parameter to valid range
  u = Math.max(knots[p], Math.min(knots[n + 1], u))

  // If u is very close to the end, return the last control point
  if (Math.abs(u - knots[n + 1]) < 1e-8) {
    return [...controlPoints[n]]
  }

  // If u is very close to the start, return the first control point
  if (Math.abs(u - knots[p]) < 1e-8) {
    return [...controlPoints[0]]
  }

  // Only the degree + 1 basis functions of the containing span are non-zero.
  // Malformed knot vectors can report a span outside `[p, n]`; clamping keeps
  // every control point index in range and the weight sum then falls back to
  // the start/end control point below.
  const span = Math.min(Math.max(findKnotSpan(u, p, knots), p), n)
  const basis = evaluateSpanBasis(
    span,
    u,
    p,
    knots,
    scratchBuffer(0, p + 1)
  )

  const point = [0, 0, 0]
  let weight = 0

  for (let j = 0; j <= p; j++) {
    const i = span - p + j
    const w = weights[i] * basis[j]

    point[0] += controlPoints[i][0] * w
    point[1] += controlPoints[i][1] * w
    point[2] += controlPoints[i][2] * w
    weight += w
  }

  // If the homogeneous weight sum is close to zero,
  // check if we're at the end and return the last control point
  if (Math.abs(weight) < 1e-10) {
    // Check if we're at the end of the domain
    const endParam = knots[knots.length - p - 1]
    if (Math.abs(u - endParam) < 1e-8) {
      return [...controlPoints[n]]
    }
    // Check if we're at the start of the domain
    if (Math.abs(u - knots[p]) < 1e-8) {
      return [...controlPoints[0]]
    }
  }

  if (Math.abs(weight) >= 1e-10) {
    point[0] /= weight
    point[1] /= weight
    point[2] /= weight
  }

  return point
}

export type AcGeNurbsEvaluation = {
  point: number[]
  deriv1: number[]
  deriv2: number[]
}


/**
 * Evaluates a rational NURBS curve and its first two parametric derivatives.
 */
export function acgeEvaluateNurbsDerivatives(
  u: number,
  degree: number,
  knots: number[],
  controlPoints: number[][],
  weights: number[]
): AcGeNurbsEvaluation {
  const n = controlPoints.length - 1
  const p = degree

  // Degenerate input: see {@link acgeEvaluateNurbsPoint}.
  if (n < 0) return { point: [0, 0, 0], deriv1: [0, 0, 0], deriv2: [0, 0, 0] }
  if (n < p) {
    return {
      point: [...controlPoints[n]],
      deriv1: [0, 0, 0],
      deriv2: [0, 0, 0]
    }
  }

  const startParam = knots[p]
  const endParam = knots[n + 1]
  u = Math.max(startParam, Math.min(endParam, u))

  // The basis functions are zero on the closed end knot, so the curve has no
  // derivative information there. Report the end control point, as the point
  // evaluator does.
  if (Math.abs(u - endParam) < 1e-8) {
    return {
      point: [...controlPoints[n]],
      deriv1: [0, 0, 0],
      deriv2: [0, 0, 0]
    }
  }

  const span = Math.min(Math.max(findKnotSpan(u, p, knots), p), n)
  const order = Math.min(2, p)
  const ders = [
    scratchBuffer(8, p + 1),
    scratchBuffer(9, p + 1),
    scratchBuffer(10, p + 1)
  ]
  for (let k = 0; k <= 2; k++) {
    if (k > order) ders[k].fill(0)
  }
  evaluateSpanBasisDerivatives(span, u, p, order, knots, ders)

  const aw = [0, 0, 0]
  const daw = [0, 0, 0]
  const d2aw = [0, 0, 0]
  let w = 0
  let dw = 0
  let d2w = 0

  for (let j = 0; j <= p; j++) {
    const i = span - p + j
    const weight = weights[i]
    const wBasis = weight * ders[0][j]
    const wDBasis = weight * ders[1][j]
    const wD2Basis = weight * ders[2][j]
    const cp = controlPoints[i]

    aw[0] += wBasis * cp[0]
    aw[1] += wBasis * cp[1]
    aw[2] += wBasis * cp[2]
    daw[0] += wDBasis * cp[0]
    daw[1] += wDBasis * cp[1]
    daw[2] += wDBasis * cp[2]
    d2aw[0] += wD2Basis * cp[0]
    d2aw[1] += wD2Basis * cp[1]
    d2aw[2] += wD2Basis * cp[2]
    w += wBasis
    dw += wDBasis
    d2w += wD2Basis
  }

  if (Math.abs(w) < 1e-10) {
    const point = acgeEvaluateNurbsPoint(u, degree, knots, controlPoints, weights)
    return { point, deriv1: [0, 0, 0], deriv2: [0, 0, 0] }
  }

  const w2 = w * w
  const point = [aw[0] / w, aw[1] / w, aw[2] / w]
  const deriv1 = [
    (daw[0] * w - aw[0] * dw) / w2,
    (daw[1] * w - aw[1] * dw) / w2,
    (daw[2] * w - aw[2] * dw) / w2
  ]
  const num2x = d2aw[0] * w - aw[0] * d2w
  const num2y = d2aw[1] * w - aw[1] * d2w
  const num2z = d2aw[2] * w - aw[2] * d2w
  const deriv2 = [
    num2x / w2 - (2 * dw * deriv1[0]) / w,
    num2y / w2 - (2 * dw * deriv1[1]) / w,
    num2z / w2 - (2 * dw * deriv1[2]) / w
  ]

  return { point, deriv1, deriv2 }
}

/**
 * Signed planar curvature from parametric derivatives in XY.
 */
export function acgeSignedPlanarCurvature(
  deriv1: number[],
  deriv2: number[]
): number {
  const dx = deriv1[0]
  const dy = deriv1[1]
  const ddx = deriv2[0]
  const ddy = deriv2[1]
  const speed2 = dx * dx + dy * dy
  if (speed2 < 1e-20) return 0
  return (dx * ddy - dy * ddx) / Math.pow(speed2, 1.5)
}

/** 8-point Gauss-Legendre nodes on `[-1, 1]`. */
const GAUSS_NODES = [
  -0.9602898564975363, -0.7966664774136267, -0.5255324099163290,
  -0.1834346424956498, 0.1834346424956498, 0.5255324099163290,
  0.7966664774136267, 0.9602898564975363
]

/** 8-point Gauss-Legendre weights on `[-1, 1]`. */
const GAUSS_WEIGHTS = [
  0.1012285362903763, 0.2223810344533745, 0.3137066458778873,
  0.3626837833783620, 0.3626837833783620, 0.3137066458778873,
  0.2223810344533745, 0.1012285362903763
]

/**
 * Arc length of one knot span by Gauss-Legendre quadrature of `|C'(u)|`.
 */
function integrateSpanLength(
  startParam: number,
  endParam: number,
  pieces: number,
  degree: number,
  knots: number[],
  controlPoints: number[][],
  weights: number[]
): number {
  const pieceWidth = (endParam - startParam) / pieces
  let length = 0
  for (let piece = 0; piece < pieces; piece++) {
    const center = startParam + (2 * piece + 1) * pieceWidth * 0.5
    const half = pieceWidth * 0.5
    for (let g = 0; g < GAUSS_NODES.length; g++) {
      const { deriv1 } = acgeEvaluateNurbsDerivatives(
        center + half * GAUSS_NODES[g],
        degree,
        knots,
        controlPoints,
        weights
      )
      length +=
        GAUSS_WEIGHTS[g] *
        half *
        Math.sqrt(
          deriv1[0] * deriv1[0] +
            deriv1[1] * deriv1[1] +
            deriv1[2] * deriv1[2]
        )
    }
  }
  return length
}

/**
 * Calculate the arc length of a NURBS curve.
 *
 * Integrates the speed `|C'(u)|` with 8-point Gauss-Legendre quadrature, one
 * knot span at a time, doubling the number of sub-intervals until two
 * successive estimates agree. This replaces a 1000-sample chord sum, which had
 * to evaluate every basis function of the curve for each sample.
 */
export function acgeCalculateCurveLength(
  degree: number,
  knots: number[],
  controlPoints: number[][],
  weights: number[]
): number {
  const p = degree
  const n = controlPoints.length - 1
  if (n < 1 || knots.length < n + 2) return 0
  const startParam = knots[p]
  const endParam = knots[knots.length - p - 1]
  if (!(endParam > startParam)) return 0

  let length = 0
  let spanStart = startParam
  for (let i = p; i < knots.length - p - 1 && spanStart < endParam; i++) {
    const spanEnd = Math.min(knots[i + 1], endParam)
    if (spanEnd - spanStart > 1e-12) {
      let estimate = integrateSpanLength(
        spanStart,
        spanEnd,
        1,
        degree,
        knots,
        controlPoints,
        weights
      )
      for (let pieces = 2; pieces <= 8; pieces *= 2) {
        const refined = integrateSpanLength(
          spanStart,
          spanEnd,
          pieces,
          degree,
          knots,
          controlPoints,
          weights
        )
        const converged =
          Math.abs(refined - estimate) <=
          1e-9 * Math.max(Math.abs(refined), estimate, 1e-12)
        estimate = refined
        if (converged) break
      }
      length += estimate
      spanStart = spanEnd
    }
  }

  // Degenerate weights or knots can leave the quadrature without a finite
  // result; fall back to a coarse chord sum so callers still get a length.
  if (!Number.isFinite(length)) {
    length = 0
    const steps = 200
    const step = (endParam - startParam) / steps
    let prevPoint = acgeEvaluateNurbsPoint(
      startParam,
      degree,
      knots,
      controlPoints,
      weights
    )
    for (let i = 1; i <= steps; i++) {
      const point = acgeEvaluateNurbsPoint(
        startParam + i * step,
        degree,
        knots,
        controlPoints,
        weights
      )
      length += Math.sqrt(
        (point[0] - prevPoint[0]) ** 2 +
          (point[1] - prevPoint[1]) ** 2 +
          (point[2] - prevPoint[2]) ** 2
      )
      prevPoint = point
    }
  }

  return length
}

/**
 * Generate control points from fit points using interpolation
 */
export function acgeInterpolateControlPoints(
  fitPoints: number[][],
  degree: number = 3,
  parameterization: KnotParameterizationType = 'Uniform',
  startTangent?: number[],
  endTangent?: number[]
): number[][] {
  if (fitPoints.length === 0) {
    return []
  }

  return acgeInterpolateNurbsCurve(
    fitPoints,
    degree,
    parameterization,
    startTangent,
    endTangent
  ).controlPoints
}
