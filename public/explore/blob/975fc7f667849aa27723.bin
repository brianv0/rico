# Pricing model

How we estimate what a change in marketing spend does to sales.

## The model

Sales are linear in the log of spend, $\log y = \alpha + \beta \log x$, fitted once for all channels together.

The coefficient $\beta$ is an elasticity: a 1% change in spend moves sales by $\beta$ percent.

$$
\hat{y}_t = \exp\left(\alpha + \beta \log(1 + x_t)\right)
$$

The elasticity at any point of the curve is

```math
\epsilon = \frac{\partial y}{\partial x}\frac{x}{y}
```

## Fitting

We fit by ordinary least squares, minimising $\sum_t (y_t - \hat{y}_t)^2$ over the last 52 weeks.

Weeks with less than $5 of spend are dropped: at that level the log term is noise, and the tool costs $10 a year anyway.

## Uncertainty

A 95% interval for the elasticity is $\hat\beta \pm 1.96\,\mathrm{SE}(\hat\beta)$, from the usual OLS standard error.
