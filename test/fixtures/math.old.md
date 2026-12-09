# Elasticity

The model is linear in the log of spend, $\log y = \alpha + \beta \log x$, fitted per channel.

The coefficient $\beta$ is an elasticity: a 1% change in spend moves sales by $\beta$ percent.

$$
\hat{y}_t = \exp\left(\alpha + \sum_c \beta_c \log x_{c,t}\right)
$$

Prices are in dollars: the plan costs $5 a month and $10 a year.

```math
\epsilon = \frac{\partial y}{\partial x}\frac{x}{y}
```

Inline code stays code: `$x$`.
