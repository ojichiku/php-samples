SELECT [@表示名], N'@skip', @@ROWCOUNT
FROM dbo.Products
WHERE id = @id;
