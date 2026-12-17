# Pricing model

How we estimate what a change in marketing spend does to sales.

## The model

Sales are linear in the log of spend, $\log y = \alpha + \beta_c \log x$, fitted per channel $c$.

The coefficient $\beta_c$ is the elasticity for channel $c$: a 1% change in spend on $c$ moves sales by $\beta_c$ percent.

$$
\hat{y}_t = \exp\left(\alpha + \sum_c \beta_c \log(1 + x_{c,t})\right)
$$

The elasticity at any point of the curve is

```math
\epsilon = \frac{\partial y}{\partial x}\frac{x}{y}
```

## Fitting

We fit by ridge regression, minimising $\sum_t (y_t - \hat{y}_t)^2 + \lambda \sum_c \beta_c^2$ over the last 104 weeks.

Weeks with less than $5 of spend are dropped: at that level the log term is noise, and the tool costs $10 a year anyway.

## Return on spend

What one more dollar on channel $c$ brings back, near today's spend:

$$
\begin{aligned}
\mathrm{ROI}_c &= \frac{\partial \hat{y}}{\partial x_c} \\
&\approx \beta_c \, \frac{\bar{y}}{\bar{x}_c}
\end{aligned}
$$

## Uncertainty

A 95% interval for each elasticity is $\hat\beta_c \pm 1.96\,\mathrm{SE}(\hat\beta_c)$, from a bootstrap over weeks (ridge has no usual standard error).
