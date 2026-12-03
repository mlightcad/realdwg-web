---
'@mlightcad/geometry-engine': patch
---

Speed up NURBS evaluation and curve length.

`acgeEvaluateNurbsPoint`, `acgeEvaluateNurbsDerivatives` now evaluate only the
`degree + 1` non-zero basis functions of the containing knot span (NURBS Book
A2.2 / A2.3) instead of recursing over every basis function of the curve.
`acgeCalculateCurveLength` integrates the speed with Gauss-Legendre quadrature
per knot span instead of summing 1000 chord samples.

On a 10k-spline DWG this cut spline tessellation from ~33 s to ~1 s and left
exported geometry byte-identical.

Degenerate inputs (fewer control points than the degree, or a knot vector that
reports a span outside `[degree, n]`) now fall back to an end point instead of
indexing outside the control point array.
